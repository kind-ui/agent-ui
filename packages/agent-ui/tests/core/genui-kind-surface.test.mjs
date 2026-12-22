import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { kindCatalog, kindReaders } from "@kind-ui/agent-ui/genui/kind";
import { compileCatalog } from "../../dist/core/genui/catalog.js";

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
    () => kindReaders.Table({ columns: [{ key: "n", label: "N" }], rows: [null] }),
    /Row 1 must be an object/,
  );
});

test("Kind readers fill what the model left out and drop what the block can't show", () => {
  assert.deepEqual(kindReaders.Facts({ items: undefined }), { items: [], columns: 1 });
  const table = kindReaders.Table({
    columns: [
      { key: "n", label: "N", type: "number", format: { style: "money", maximumFractionDigits: 99 } },
      { key: "s", label: "S", type: "chart" },
    ],
    rows: [{ n: 1, extra: true }],
  });
  assert.deepEqual(table.columns, [
    { key: "n", label: "N", type: "number", format: {} },
    { key: "s", label: "S", type: "text" },
  ]);
  assert.deepEqual(table.rows, [{ n: 1, s: null }]);
  assert.throws(
    () =>
      kindReaders.Table({
        columns: [
          { key: "a", label: "A" },
          { key: "a", label: "B" },
        ],
      }),
    /share a key/,
  );
});
