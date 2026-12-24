import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { kindCatalog, kindReaders } from "@kind-ui/agent-ui/experimental/genui/kind";
import { compileCatalog } from "../../dist/core/genui/catalog.js";

const open = { urlCheck: (url) => url };

test("the shipped Kind catalog is the one build-genui-basic.mjs compiles", () => {
  const document = JSON.parse(
    readFileSync(new URL("../../src/core/genui/kind-catalog.v1.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(
    kindCatalog,
    compileCatalog(document),
    "kind-catalog.ts is stale: run npm run build:genui-basic",
  );
});

test("a null item in a Kind block's list is that block's error, not a throw inside the block", () => {
  assert.throws(
    () => kindReaders.Facts({ items: [{ label: "Weight", value: "1.24 kg" }, null] }),
    /Fact 2 needs a label and a value/,
  );
  assert.throws(
    () => kindReaders.Table({ columns: [{ key: "n", label: "N" }], rows: [null] }, open),
    /Row 1 must be an object/,
  );
});

test("Kind readers fill what the model left out and drop what the block can't show", () => {
  assert.deepEqual(kindReaders.Facts({ items: undefined }), { items: [], columns: 1 });
  const table = kindReaders.Table(
    {
      columns: [
        { key: "n", label: "N", type: "number", format: { style: "money", maximumFractionDigits: 99 } },
        { key: "s", label: "S", type: "chart" },
      ],
      rows: [{ n: 1, extra: true }],
    },
    open,
  );
  assert.deepEqual(table.columns, [
    { key: "n", label: "N", type: "number", format: {} },
    { key: "s", label: "S", type: "text" },
  ]);
  assert.deepEqual(table.rows, [{ n: 1, s: null }]);
  assert.throws(
    () =>
      kindReaders.Table(
        {
          columns: [
            { key: "a", label: "A" },
            { key: "a", label: "B" },
          ],
        },
        open,
      ),
    /share a key/,
  );
});

test("a Table link the surface's URL policy blocks keeps its text and loses its link", () => {
  const urlCheck = (url) => (url.startsWith("https://docs.example/") ? url : undefined);
  const table = kindReaders.Table(
    {
      columns: [{ key: "l", label: "Link", type: "link" }],
      rows: [
        { l: { text: "Docs", href: "https://docs.example/a" } },
        { l: { text: "Evil", href: "http://evil.example/" } },
        { l: "https://evil.example/2" },
      ],
    },
    { urlCheck },
  );
  assert.deepEqual(
    table.rows.map((row) => row.l),
    [
      { text: "Docs", href: "https://docs.example/a" },
      { text: "Evil", href: "" },
      { text: "https://evil.example/2", href: "" },
    ],
  );
});

test("a Table link the URL policy rewrites links to the rewritten URL", () => {
  const table = kindReaders.Table(
    { columns: [{ key: "l", label: "Link", type: "link" }], rows: [{ l: "https://docs.example/a" }] },
    { urlCheck: (url) => `https://go.example/?to=${encodeURIComponent(url)}` },
  );
  assert.deepEqual(table.rows[0].l, {
    text: "https://docs.example/a",
    href: "https://go.example/?to=https%3A%2F%2Fdocs.example%2Fa",
  });
});
