import assert from "node:assert/strict";
import { test } from "node:test";
import { pathItems, treeValues } from "@kind-ui/agent-ui/core";

test("pathItems and treeValues list folders and files by path", () => {
  const items = pathItems([{ path: "src/a.ts", change: "added" }, { path: "README.md" }, { path: "empty/" }]);
  assert.deepEqual(treeValues(items), { branches: ["src", "empty"], leaves: ["src/a.ts", "README.md"] });
});

test("pathItems leaves out a file whose path is also a folder", () => {
  const items = pathItems([{ path: "src" }, { path: "src/a.ts" }]);
  assert.deepEqual(treeValues(items), { branches: ["src"], leaves: ["src/a.ts"] });
});

test("pathItems keeps empty and object-like names, and lists each path once", () => {
  const items = pathItems(
    ["b.ts", "/a.ts", "a.ts", "lib/", "b.ts", "__proto__/constructor", "constructor"].map((path) => ({
      path,
    })),
  );
  assert.deepEqual(
    items.map(({ value, label, children }) => [
      value,
      label,
      children?.map((child) => [child.value, child.label]),
    ]),
    [
      ["", "", [["a.ts", "a.ts"]]],
      ["lib", "lib", []],
      ["__proto__", "__proto__", [["__proto__/constructor", "constructor"]]],
      ["b.ts", "b.ts", undefined],
      ["a.ts", "a.ts", undefined],
      ["constructor", "constructor", undefined],
    ],
  );
});
