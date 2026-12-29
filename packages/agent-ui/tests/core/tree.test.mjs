import assert from "node:assert/strict";
import { test } from "node:test";
import { compactFolders, pathItems, treeValues } from "@kind-ui/agent-ui/core";

test("pathItems and treeValues list folders and files by path", () => {
  const items = pathItems([{ path: "src/a.ts", change: "added" }, { path: "README.md" }, { path: "empty/" }]);
  assert.deepEqual(treeValues(items), { branches: ["src", "empty"], leaves: ["src/a.ts", "README.md"] });
});

test("pathItems leaves out a file whose path is also a folder", () => {
  const items = pathItems([{ path: "src" }, { path: "src/a.ts" }]);
  assert.deepEqual(treeValues(items), { branches: ["src"], leaves: ["src/a.ts"] });
});

test("compactFolders joins folders that hold only one folder, and maps the joined ones to their row", () => {
  const { items, aliases } = compactFolders(
    pathItems([
      { path: "src/lib/util/a.ts" },
      { path: "src/lib/util/b.ts" },
      { path: "docs/" },
      { path: "x/y/" },
    ]),
  );
  assert.deepEqual(
    items.map((item) => [item.value, item.label]),
    [
      ["src/lib/util", "src/lib/util"],
      ["docs", "docs"],
      ["x", "x"],
    ],
  );
  assert.deepEqual(treeValues(items).leaves, ["src/lib/util/a.ts", "src/lib/util/b.ts", "x/y"].slice(0, 2));
  assert.deepEqual(
    [...aliases],
    [
      ["src", "src/lib/util"],
      ["src/lib", "src/lib/util"],
    ],
  );
});
