import assert from "node:assert/strict";
import { test } from "node:test";
import { splitChunks } from "../check-size.mjs";

const chunk = (fileName, extra = {}) => ({ type: "chunk", fileName, code: fileName, imports: [], ...extra });

test("splitChunks keeps what loads with the entry apart from each dynamic chunk and what only it brings", () => {
  const output = [
    chunk("entry.js", { isEntry: true, imports: ["shared.js"] }),
    chunk("shared.js"),
    chunk("regex-1.js", {
      isDynamicEntry: true,
      facadeModuleId: "/dist/core/genui/regex.js",
      imports: ["shared.js"],
    }),
    chunk("structure-2.js", {
      isDynamicEntry: true,
      facadeModuleId: "/dist/core/genui/structure.js",
      imports: ["graph.js"],
    }),
    chunk("graph.js"),
  ];
  const { eager, lazy } = splitChunks(output);
  const names = (chunks) => chunks.map((each) => each.fileName).sort();
  assert.deepEqual(names(eager), ["entry.js", "shared.js"]);
  assert.deepEqual([...lazy.keys()].sort(), ["regex", "structure"]);
  assert.deepEqual(names(lazy.get("regex")), ["regex-1.js"]);
  assert.deepEqual(names(lazy.get("structure")), ["graph.js", "structure-2.js"]);
});

test("a dynamic import of a chunk that also loads statically counts with the entry", () => {
  const output = [
    chunk("entry.js", { isEntry: true, imports: ["both.js"] }),
    chunk("both.js", { isDynamicEntry: true, facadeModuleId: "/dist/both.js" }),
  ];
  const { eager, lazy } = splitChunks(output);
  assert.equal(eager.length, 2);
  assert.equal(lazy.size, 0);
});

test("only separately budgeted chunks are excluded from a combined budget", () => {
  const output = [
    chunk("entry.js", { isEntry: true }),
    chunk("sheet.js", { isDynamicEntry: true, facadeModuleId: "/dist/sheet.js", imports: ["shared.js"] }),
    chunk("redact.js", { isDynamicEntry: true, facadeModuleId: "/dist/redact.js", imports: ["shared.js"] }),
    chunk("shared.js"),
  ];
  const { eager, lazy } = splitChunks(output, new Set(["redact"]));
  assert.deepEqual(eager.map(({ fileName }) => fileName).sort(), ["entry.js", "shared.js", "sheet.js"]);
  assert.deepEqual([...lazy.keys()], ["redact"]);
  assert.deepEqual(
    lazy.get("redact").map(({ fileName }) => fileName),
    ["redact.js"],
  );
});
