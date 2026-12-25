import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { checkEntryBudget, splitChunks } from "../check-size.mjs";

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

const core = [
  chunk("entry.js", { isEntry: true, imports: ["trigger.js"] }),
  chunk("trigger.js"),
  chunk("sheet.js", { isDynamicEntry: true, facadeModuleId: "/dist/sheet.js" }),
];
const bytes = (chunks) => chunks.reduce((total, { code }) => total + gzipSync(code).length, 0);
const eagerBytes = bytes(core.slice(0, 2));
const sheetBytes = bytes(core.slice(2));

test("the core size check fails when eager chunks together exceed the eager limit", () => {
  const lines = [];
  const passes = checkEntryBudget(
    "./core",
    core,
    { "./core": eagerBytes - 1, lazy: { "./core sheet": sheetBytes } },
    (line) => lines.push(line),
  );
  assert.equal(passes, false);
  assert.match(lines[0], /^over: \.\/core \d+ B gzip/);
  assert.match(lines[1], /^ok: \.\/core sheet /);
});

test("the core size check budgets the lazy sheet separately from eager chunks", () => {
  const budget = { "./core": eagerBytes, lazy: { "./core sheet": sheetBytes - 1 } };
  const lines = [];
  const report = (line) => lines.push(line);
  assert.equal(checkEntryBudget("./core", core, budget, report), false);
  assert.match(lines[0], /^ok: \.\/core \d+ B gzip/);
  assert.match(lines[1], /^over: \.\/core sheet /);
  budget.lazy["./core sheet"] = sheetBytes;
  assert.equal(checkEntryBudget("./core", core, budget, report), true);
});

test("the total size check counts a chunk shared by two lazy entries once", () => {
  const shared = chunk("shared.js");
  const sheet = { ...core[2], imports: [shared.fileName] };
  const panel = chunk("panel.js", {
    isDynamicEntry: true,
    facadeModuleId: "/dist/panel.js",
    imports: [shared.fileName],
  });
  const output = [...core.slice(0, 2), sheet, panel, shared];
  const total = bytes(output);
  const budget = {
    "./core": eagerBytes,
    lazy: { "./core sheet": bytes([sheet, shared]), "./core panel": bytes([panel, shared]) },
    total: { "./core": total },
  };
  const lines = [];
  const report = (line) => lines.push(line);
  assert.equal(checkEntryBudget("./core", output, budget, report), true);
  assert.ok(lines.every((line) => line.startsWith("ok:")));
  budget.total["./core"] -= 1;
  lines.length = 0;
  assert.equal(checkEntryBudget("./core", output, budget, report), false);
  assert.deepEqual(
    lines.filter((line) => !line.startsWith("ok:")),
    [`over: ./core total ${total} B gzip (limit ${total - 1} B)`],
  );
});

test("a single-export lazy budget is checked separately from the full core entry", () => {
  const budget = {
    "./core": eagerBytes,
    lazy: { "./core sheet": sheetBytes, "./core composerPrimitive sheet": sheetBytes - 1 },
  };
  const lines = [];
  const report = (line) => lines.push(line);
  assert.equal(checkEntryBudget("./core", core, budget, report), true);
  assert.equal(checkEntryBudget("./core composerPrimitive", core, budget, report, eagerBytes), false);
  assert.deepEqual(
    lines.filter((line) => line.startsWith("over:")),
    [`over: ./core composerPrimitive sheet ${sheetBytes} B gzip (limit ${sheetBytes - 1} B)`],
  );
});
