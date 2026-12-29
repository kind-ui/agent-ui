import assert from "node:assert/strict";
import { test } from "node:test";
import { changeReviewPrimitive, fileTreePrimitive } from "@kind-ui/agent-ui/core";

const entries = [
  { path: "src/lib/a.ts", change: "added", additions: 2 },
  { path: "src/lib/b.ts" },
  { path: "README.md" },
];

test("compact folders show one row for a chain of single folders, and expand takes any folder in it", () => {
  const changes = [];
  const instance = fileTreePrimitive({
    entries,
    compactFolders: true,
    onExpandedChange: (expanded) => changes.push(expanded),
  });
  const state = instance.get();
  assert.deepEqual(
    state.items.map((item) => item.value),
    ["src/lib", "README.md"],
  );
  assert.equal(state.rows["src/lib"].name, "src/lib");
  assert.equal(state.rows["src/lib"].change, "added");
  assert.equal(instance.api.expand("src"), true);
  assert.deepEqual(changes, [["src/lib"]]);
  instance.destroy();
});

test("reveal opens the folders around the selected file", () => {
  const instance = fileTreePrimitive({ entries, defaultValue: "src/lib/b.ts" });
  assert.equal(instance.api.reveal("missing.ts"), false);
  assert.equal(instance.api.reveal(), true);
  assert.deepEqual(instance.api.getExpanded(), ["src", "src/lib"]);
  instance.destroy();
});

test("revealSelected opens the folders around a new selection", () => {
  const frames = [];
  globalThis.requestAnimationFrame = (run) => frames.push(run);
  globalThis.cancelAnimationFrame = () => {};
  try {
    const instance = fileTreePrimitive({ entries, value: null, revealSelected: true });
    instance.setOptions({ entries, value: "src/lib/a.ts", revealSelected: true });
    for (const run of frames.splice(0)) run();
    assert.deepEqual(instance.api.getExpanded(), ["src", "src/lib"]);
    instance.destroy();
  } finally {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  }
});

test("loadChildren reaches the Tree, and the folder opens once its files are in", async () => {
  const loads = [];
  const instance = fileTreePrimitive({
    entries: [{ path: "src/" }],
    loadChildren: (path) => {
      loads.push(path);
      instance.setOptions({ entries: [{ path: "src/a.ts" }], loadChildren: instance.options?.loadChildren });
    },
  });
  const tree = instance.api.treeState(instance.get());
  assert.equal(typeof tree.loadChildren, "function");
  await tree.loadChildren("src", { signal: new AbortController().signal });
  assert.deepEqual(loads, ["src"]);
  assert.deepEqual(instance.api.getExpanded(), ["src"]);
  assert.equal(fileTreePrimitive({ entries }).api.treeState(instance.get()).loadChildren, undefined);
  instance.destroy();
});

test("a summary-only review shows its header alone, and never opens its files", () => {
  const files = [
    { path: "a.ts", before: "a\n", after: "b\n" },
    { path: "b.ts", before: "", after: "c\n" },
  ];
  const instance = changeReviewPrimitive({ files, summaryOnly: true, collapsible: true });
  assert.equal(instance.get().title, "2 files changed");
  assert.equal(instance.api.isExpanded(), false);
  assert.equal(instance.api.expand, undefined);
  assert.equal(instance.api.next, undefined);
  assert.equal(instance.api.setExpanded(true), false);
  instance.destroy();
});
