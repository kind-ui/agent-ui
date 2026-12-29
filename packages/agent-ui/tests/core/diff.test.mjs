import assert from "node:assert/strict";
import { test } from "node:test";
import { diffCounts, diffCountsName, diffPrimitive, diffRows } from "@kind-ui/agent-ui/core";

function bindRoot(instance) {
  const previous = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  try {
    return instance.api.bindRoot({});
  } finally {
    if (previous) globalThis.ResizeObserver = previous;
    else delete globalThis.ResizeObserver;
  }
}

test("structured hunks keep host line numbers and contribute actual change counts", () => {
  const hunks = [{ oldStart: 50, oldLines: 1, newStart: 60, newLines: 2, lines: ["-old", "+new", "+extra"] }];
  const rows = diffRows({ hunks });
  assert.equal(rows.added, 2);
  assert.equal(rows.removed, 1);
  assert.equal(rows.hunks[0].rows[0].oldLine, 50);
  assert.equal(rows.hunks[0].rows[1].newLine, 60);
  assert.equal(diffRows({ hunks }, rows), rows);
});

test("unloaded files contribute their counts and load only after opening", async () => {
  const files = [
    { path: "a.ts", loaded: false, additions: 42, deletions: 8 },
    { path: "b.ts", loaded: false, additions: 2, deletions: 0 },
  ];
  const calls = [];
  const request = Promise.withResolvers();
  const onLoadFile = (path) => {
    calls.push(path);
    return request.promise;
  };
  const instance = diffPrimitive({ files, onLoadFile });
  assert.equal(instance.get().summary.added, 44);
  assert.equal(instance.get().files["a.ts"].removed, 8);
  assert.equal(instance.get().tables["a.ts"], undefined);
  await Promise.resolve();
  assert.deepEqual(calls, []);
  const unbind = bindRoot(instance);
  instance.api.setOpen("a.ts", true);
  await Promise.resolve();
  assert.deepEqual(calls, ["a.ts"]);
  assert.equal(instance.get().files["a.ts"].note, "Loading changes…");
  instance.setOptions({ files: [{ path: "a.ts", before: "old", after: "new" }, files[1]], onLoadFile });
  request.resolve();
  await request.promise;
  assert.equal(instance.get().files["a.ts"].note, "");
  assert.equal(instance.get().files["a.ts"].added, 1);
  assert.ok(instance.get().tables["a.ts"].length > 0);
  unbind();
  instance.destroy();
});

test("an unloaded file's notes come from messages and labels", async () => {
  const files = [{ path: "a.ts", loaded: false, additions: 1, deletions: 0 }];
  const request = Promise.withResolvers();
  const messages = { diff: { notLoaded: "Pas chargé", loading: "Chargement…" } };
  const instance = diffPrimitive({ files, messages, onLoadFile: () => request.promise });
  assert.equal(instance.get().files["a.ts"].note, "Pas chargé");
  const unbind = bindRoot(instance);
  await Promise.resolve();
  assert.equal(instance.get().files["a.ts"].note, "Chargement…");
  instance.setOptions({
    files,
    messages,
    labels: { loading: "Loading file" },
    onLoadFile: () => request.promise,
  });
  assert.equal(instance.get().files["a.ts"].note, "Loading file");
  unbind();
  instance.destroy();
});

test("refreshing counts does not duplicate a pending load, and a failed load can be retried", async () => {
  const files = [{ path: "a.ts", loaded: false, additions: 1, deletions: 1 }];
  let calls = 0;
  const request = Promise.withResolvers();
  const onLoadFile = () => {
    calls++;
    return request.promise;
  };
  const instance = diffPrimitive({ files, onLoadFile });
  await Promise.resolve();
  assert.equal(calls, 0);
  const unbind = bindRoot(instance);
  await Promise.resolve();
  assert.equal(calls, 1);
  instance.setOptions({ files: [{ ...files[0], additions: 2 }], onLoadFile });
  await Promise.resolve();
  assert.equal(calls, 1);
  assert.equal(instance.get().summary.added, 2);
  instance.api.setOpen("a.ts", false);
  instance.api.setOpen("a.ts", true);
  await Promise.resolve();
  assert.equal(calls, 1);
  request.reject(new Error("Request failed"));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(instance.get().files["a.ts"].note, "Couldn't load changes. Close and reopen to retry.");
  instance.api.setOpen("a.ts", false);
  instance.api.setOpen("a.ts", true);
  await Promise.resolve();
  assert.equal(calls, 2);
  unbind();
  instance.destroy();
});

test("opening multiple files skips a request if an earlier callback supplied that file", async () => {
  const files = ["a.ts", "b.ts"].map((path) => ({ path, loaded: false }));
  const calls = [];
  const onLoadFile = (path) => {
    calls.push(path);
    instance.setOptions({ files: files.map(({ path }) => ({ path, after: "loaded" })), onLoadFile });
  };
  const instance = diffPrimitive({ files, defaultOpen: ["a.ts", "b.ts"], onLoadFile });
  const unbind = bindRoot(instance);
  await Promise.resolve();
  assert.deepEqual(calls, ["a.ts"]);
  unbind();
  instance.destroy();
});

// A one-file Diff's rows as the page would draw them: "-old", "+new", " same", "[changed]" words, a run's "Show 3
// lines" and a change's title. In the split layout, "old | new".
const drawn = (file, view, options = {}) => {
  const instance = diffPrimitive({ files: [{ path: "a.ts", ...file }], view, ...options });
  const state = instance.get();
  instance.destroy();
  const signs = { add: "+", remove: "-", context: " " };
  const line = ({ kind, show, pieces }) => {
    if (kind === "collapsed") return show;
    if (kind === "empty") return "";
    return signs[kind] + pieces.map(({ text, changed }) => (changed ? `[${text}]` : text)).join("");
  };
  return state.tables["a.ts"].map(({ kind, key }) => {
    if (kind === "change") return state.changes[key].title;
    if (kind === "pair") return `${line(state.lines[`${key}|old`])} | ${line(state.lines[`${key}|new`])}`;
    return line(state.lines[key]);
  });
};

test("a patch's headers say what happened to the file", () => {
  const renamed = diffRows({
    patch:
      "diff --git a/old/a.ts b/new/a.ts\nsimilarity index 90%\nrename from old/a.ts\nrename to new/a.ts\n",
  });
  assert.deepEqual(renamed.file, { path: "new/a.ts", oldPath: "old/a.ts", status: "renamed" });
  assert.equal(renamed.hunks.length, 0);
  const binary = diffRows({ patch: "diff --git a/b.png b/b.png\nBinary files a/b.png and b/b.png differ\n" });
  assert.equal(binary.binary, true);
  const added = diffRows({ patch: "--- /dev/null\n+++ b/c.ts\n@@ -0,0 +1,2 @@\n+a\n+b\n" });
  assert.deepEqual(added.file, { path: "c.ts", status: "added" });
  assert.equal(added.added, 2);
});

test("a streamed patch shows the lines of its last change so far, and keeps the rows it parsed", () => {
  const head = "--- a/a.ts\n+++ b/a.ts\n@@ -1,3 +1,4 @@\n a\n-b\n+B\n";
  const first = diffRows({ patch: head });
  assert.deepEqual(
    first.hunks[0].rows.map((row) => row.kind),
    ["context", "remove", "add"],
  );
  const next = diffRows({ patch: `${head}+c\n` }, first);
  assert.equal(next.hunks[0].rows[0], first.hunks[0].rows[0]);
  assert.equal(next.added, 2);
});

test("changed words pair by similarity, and a line rewritten past the limit isn't marked", () => {
  const patch =
    "@@ -1,2 +1,2 @@\n-const ok = compare(a, b);\n-return x;\n+let y = 1;\n+const ok = await compare(a, b);\n";
  assert.deepEqual(drawn({ patch }), [
    "-const ok = compare(a, b);",
    "-return x;",
    "+let y = 1;",
    "+const ok = [await ]compare(a, b);",
  ]);
});

test("the split layout sets an edited line beside its edit, and the lines between edits by position", () => {
  const split = (before, after) => drawn({ before, after }, { layout: "split" });
  assert.deepEqual(split("a\nfoo(1)\nc\n", "a\nzzz\nfoo(2)\nc\n"), [
    " a |  a",
    " | +zzz",
    "-foo([1]) | +foo([2])",
    " c |  c",
  ]);
  assert.deepEqual(split("one(1)\ngone\ntwo(1)\n", "one(2)\nQQQQ\ntwo(2)\n"), [
    "-one([1]) | +one([2])",
    "-gone | +QQQQ",
    "-two([1]) | +two([2])",
  ]);
});

test("a line rewritten throughout stays on one row in the split layout, without word marks", () => {
  assert.deepEqual(
    drawn({ before: "a\nreturn x;\nc\n", after: "a\nthrow new Error();\nc\n" }, { layout: "split" }),
    [" a |  a", "-return x; | +throw new Error();", " c |  c"],
  );
});

test("a block too long to pair splits by position, and marks each line against the one beside it", () => {
  const lines = (list) => `${list.join("\n")}\n`;
  const calls = Array.from({ length: 41 }, (_, i) => `call(${i}, old)`);
  const rows = drawn(
    { before: lines(calls), after: lines(["added()", ...calls.map((line) => line.replace("old", "new"))]) },
    { layout: "split" },
  );
  assert.equal(rows.length, 42);
  assert.equal(rows[0], "-call(0, old) | +added()");
  assert.equal(rows[1], "-call([1], [old]) | +call([0], [new])");
  assert.equal(rows[41], " | +call(40, new)");
});

test("a file's column headers keep their identity until its layout changes or it leaves", () => {
  const files = [{ path: "a.ts", before: "", after: "x\n" }];
  const instance = diffPrimitive({ files });
  const first = instance.api.columns("a.ts");
  assert.equal(instance.api.columns("a.ts"), first);
  instance.api.setView({ layout: "split" });
  assert.deepEqual(
    instance.api.columns("a.ts").map(({ name }) => name),
    ["Old line", "Old code", "New line", "New code"],
  );
  instance.api.setView({ layout: "unified" });
  const kept = instance.api.columns("a.ts");
  instance.setOptions({ files: [] });
  instance.setOptions({ files });
  assert.notEqual(instance.api.columns("a.ts"), kept);
  instance.destroy();
});

test("whitespace ignored, a moved line reads as unchanged and an edited one marks only its edit", () => {
  const file = { before: "a();\nlet b = 1;\nc();\n", after: "if (x) {\n  a();\n  let b = 2;\n  c();\n}\n" };
  const lines = ["+if (x) {", "   a();", "-let b = [1];", "+  let b = [2];", "   c();", "+}"];
  assert.deepEqual(drawn(file, { ignoreWhitespace: true }), lines);
  // The old side keeps its own spacing.
  assert.equal(drawn(file, { ignoreWhitespace: true, layout: "split" })[1], " a(); |    a();");
});

test("changes that only move spacing fold with the lines around them, and keep their header while they're decided", () => {
  const body = (indent, end) =>
    `${Array.from({ length: 40 }, (_, i) => `${i === 10 ? indent : ""}line ${i}`).join("\n")}\n${end}\n`;
  const file = { before: body("", "old"), after: body("\t", "new") };
  const view = { ignoreWhitespace: true };
  assert.deepEqual(drawn(file, view), [
    "Show 37 lines",
    "Change 2 of 2 · line 38",
    " line 37",
    " line 38",
    " line 39",
    "-old",
    "+new",
  ]);
  assert.deepEqual(drawn(file, view, { onKeep() {} }).slice(0, 3), [
    "Show 7 lines",
    "Change 1 of 2 · line 8 · only spacing",
    "Show 7 lines",
  ]);
});

test("a file of many lines draws the first of them until it's measured", () => {
  const after = `${"x\n".repeat(5000)}`;
  assert.equal(drawn({ before: "", after }).length, 40);
});

test("the highlighter gets the lines of files in the page, and those of a thousand characters as empty ones", async () => {
  const asked = [];
  const highlight = async (code) => {
    asked.push(code.split("\n"));
    return [{ content: code, color: "red" }];
  };
  const files = [
    { path: "a.ts", before: "", after: `${"y".repeat(1001)}\nx\n` },
    { path: "b.ts", before: "", after: "z\n" },
  ];
  const instance = diffPrimitive({ files, defaultOpen: ["a.ts", "b.ts"], highlight });
  instance.api.bindViewport({}, "a.ts");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(asked, [["", "x"]]);
  const { lines } = instance.get();
  assert.equal(lines["a.ts#0.0"].pieces[0].color, undefined);
  assert.equal(lines["a.ts#0.1"].pieces[0].color, "red");
  instance.destroy();
});

test("a file whose earlier text changed is highlighted again, and keeps its colors until then", async () => {
  const asked = [];
  const settle = [];
  const highlight = (code) => {
    asked.push(code);
    return new Promise((resolve) =>
      settle.push(() => resolve([{ content: code, color: `rgb(${asked.length})` }])),
    );
  };
  const file = (first) => ({ path: "a.ts", before: "", after: `${first}\nx\n` });
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  const instance = diffPrimitive({ files: [file("/*")], highlight });
  instance.api.bindViewport({}, "a.ts");
  settle.shift()();
  await tick();
  const color = () => instance.get().lines["a.ts#0.1"].pieces[0].color;
  assert.equal(color(), "rgb(1)");
  instance.setOptions({ files: [file("//")], highlight });
  assert.equal(color(), "rgb(1)");
  settle.shift()();
  await tick();
  assert.equal(color(), "rgb(2)");
  // Colors asked for text the file no longer has never replace the ones it shows.
  instance.setOptions({ files: [file("a")], highlight });
  instance.setOptions({ files: [file("b")], highlight });
  settle.shift()();
  await tick();
  assert.equal(color(), "rgb(2)");
  settle.shift()();
  await tick();
  assert.equal(color(), "rgb(4)");
  assert.deepEqual(asked, ["/*\nx", "//\nx", "a\nx", "b\nx"]);
  instance.destroy();
});

test("a line put back as it was keeps its colors when the request for its other text answers", async () => {
  const settle = [];
  const highlight = (code) =>
    new Promise((resolve) => settle.push(() => resolve([{ content: code, color: code }])));
  const files = (text) => [{ path: "a.ts", before: "", after: `${text}\n` }];
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  const instance = diffPrimitive({ files: files("alpha"), highlight });
  instance.api.bindViewport({}, "a.ts");
  settle.shift()();
  await tick();
  instance.setOptions({ files: files("beta"), highlight });
  instance.setOptions({ files: files("alpha"), highlight });
  settle.shift()();
  await tick();
  assert.equal(instance.get().lines["a.ts#0.0"].pieces[0].color, "alpha");
  instance.destroy();
});

test("a view the host was given and writes to changes no other Diff's", () => {
  const files = [{ path: "a.ts", before: "", after: "x\n" }];
  let given;
  const first = diffPrimitive({ files, onViewChange: (view) => (given = view) });
  first.api.setView({ wrap: true });
  given.wrap = false;
  const second = diffPrimitive({ files });
  second.api.setView({ wrap: true });
  assert.equal(second.get().view.wrap, true);
  second.api.getView().wrap = false;
  assert.equal(second.get().view.wrap, true);
  for (const instance of [first, second]) instance.destroy();
});

test("expandAll opens every run that shows, spacing ones too, and no later file's", () => {
  const spaced = { path: "a.ts", patch: "@@ -1,2 +1,2 @@\n a\n-b\n+ b\n" };
  const instance = diffPrimitive({ files: [spaced], view: { ignoreWhitespace: true } });
  assert.equal(instance.get().tables["a.ts"].length, 1);
  instance.api.expandAll();
  assert.equal(instance.get().tables["a.ts"].length, 2);
  assert.equal(instance.api.expandAll, undefined);
  instance.destroy();
});

test("a file named after an object's own method shows its lines and can be undone", () => {
  const undone = [];
  const instance = diffPrimitive({
    files: [{ path: "constructor", before: "", after: "x\n" }],
    onUndo: (target) => undone.push(target),
  });
  assert.equal(instance.get().tables.constructor.length, 1);
  instance.api.undo("constructor");
  assert.deepEqual(undone, [{ path: "constructor" }]);
  instance.destroy();
});

test("unchanged runs fold to 3 lines on each side of a change", () => {
  const before = `${Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join("\n")}\n`;
  const after = before.replace("line 2\n", "line two\n").replace("line 25\n", "line twenty-five\n");
  const { hunks, end } = diffRows({ before, after });
  assert.equal(hunks.length, 2);
  assert.deepEqual(
    hunks[1].gap.map((row) => [row.kind, row.lines?.length]),
    [["collapsed", 16]],
  );
  assert.deepEqual(
    end.map((row) => row.kind),
    ["context", "context"],
  );
});

test("a long file with edits all along it compares in sections, and its rows are still both files", () => {
  const lines = Array.from({ length: 6000 }, (_, i) => (i % 5 === 0 ? "" : `line ${i}`));
  const edited = lines.flatMap((line, i) => (i % 40 === 3 ? [`${line} edited`, "and more"] : line));
  const before = `${lines.join("\n")}\n`;
  const after = `${edited.join("\n")}\n`;
  const { hunks, end, added, removed } = diffRows({ before, after });
  const flat = (rows) => rows.flatMap((row) => (row.lines ? flat(row.lines) : [row]));
  const rows = flat([...hunks.flatMap((hunk) => [...hunk.gap, ...hunk.rows]), ...end]);
  const side = (skip, number) =>
    rows
      .filter((row) => row.kind !== skip)
      .map((row, i) => (row[number] === i + 1 ? row.text : `line ${i + 1}?`));
  assert.deepEqual(side("add", "oldLine"), lines);
  assert.deepEqual(side("remove", "newLine"), edited);
  assert.deepEqual([hunks.length, added, removed], [150, 300, 150]);
});

test("a long addition stays an addition, beside edits elsewhere too", () => {
  const lines = Array.from({ length: 10000 }, (_, i) => `line ${i}`);
  const more = Array.from({ length: 3000 }, (_, i) => `more ${i}`);
  const counts = (after) => {
    const { added, removed } = diffRows({ before: lines.join("\n"), after: after.join("\n") });
    return [added, removed];
  };
  assert.deepEqual(counts([...lines.slice(0, 500), ...more, ...lines.slice(500)]), [3000, 0]);
  const edited = lines.slice(500).map((line, i) => (i % 1000 === 7 ? `${line}!` : line));
  assert.deepEqual(counts([...lines.slice(0, 500), ...more, ...edited]), [3010, 10]);
});

test("changes compared in sections can't be kept or undone one by one, since a host may number them another way", () => {
  const lines = Array.from({ length: 4000 }, (_, i) => `line ${i}`);
  const edited = lines.map((line, i) => (i % 5 === 0 ? `${line}!` : line));
  const instance = diffPrimitive({
    files: [{ path: "a.ts", before: lines.join("\n"), after: edited.join("\n") }],
    onUndo() {},
  });
  const { files, changes } = instance.get();
  assert.equal(files["a.ts"].actionable, true);
  assert.ok(Object.values(changes).every((change) => !change.actionable));
  instance.destroy();
  // One change here, many in the host's comparison: its first decision isn't the file's.
  const file = { path: "a.ts", before: "old\n".repeat(1000), after: "new\n".repeat(1000) };
  const swapped = diffPrimitive({ files: [{ ...file, changes: [{ decision: "kept" }] }], onUndo() {} });
  assert.equal(swapped.get().files["a.ts"].decision, undefined);
  swapped.destroy();
});

test("a file rewritten throughout shows as one replacing the other, without a long search", () => {
  const file = (name) => Array.from({ length: 3000 }, (_, i) => `${name} ${i}`).join("\n");
  const { hunks, added, removed } = diffRows({ before: file("old"), after: file("new") });
  assert.deepEqual([hunks.length, added, removed], [1, 3000, 3000]);
  // The text after the last line break is no line of either file.
  const { hunks: ended } = diffRows({ before: "old\n".repeat(1000), after: "new\n".repeat(1000) });
  assert.equal(ended[0].rows.length, 2000);
});

test("counts leave out the zero side and use a real minus sign", () => {
  assert.equal(diffCounts(120, 8), "+120 \u22128");
  assert.equal(diffCounts(38, 0), "+38");
  assert.equal(diffCountsName(1, 3), "1 addition, 3 deletions");
});

test("a line that didn't change keeps its object when another file changes", () => {
  const a = { path: "a.ts", before: "one\n", after: "two\n" };
  const instance = diffPrimitive({ files: [a, { path: "b.ts", before: "", after: "x\n" }] });
  const line = () => instance.get().lines["a.ts#0.1"];
  const before = line();
  instance.setOptions({ files: [a, { path: "b.ts", before: "", after: "y\n" }] });
  assert.equal(line(), before);
  instance.destroy();
});

test("a patch beside the full text folds the unchanged lines between and after its changes", () => {
  const before = `${Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join("\n")}\n`;
  const after = before.replace("line 15\n", "line fifteen\n");
  const patch =
    "@@ -12,7 +12,7 @@\n line 12\n line 13\n line 14\n-line 15\n+line fifteen\n line 16\n line 17\n line 18\n";
  const plain = diffRows({ patch });
  assert.deepEqual(plain.hunks[0].gap, []);
  assert.deepEqual(plain.end, []);
  const full = diffRows({ patch, after });
  assert.deepEqual(full.hunks[0].span, { oldStart: 12, oldLines: 7, newStart: 12, newLines: 7 });
  assert.deepEqual(
    full.hunks[0].gap.map((row) => [row.kind, row.lines?.length]),
    [["collapsed", 11]],
  );
  assert.equal(full.hunks[0].gap[0].lines[0].newLine, 1);
  assert.deepEqual(
    full.end.map((row) => [row.kind, row.lines?.length]),
    [["collapsed", 12]],
  );
  assert.equal(full.added, 1);
  assert.equal(full.removed, 1);
  // Text that doesn't match the patch leaves its rows as they were.
  assert.deepEqual(diffRows({ patch, after: "other\n" }).hunks[0].gap, []);
});

test("Keep and Undo hand back a file's id, and reveal finds a file by its id", () => {
  const kept = [];
  const files = [{ id: "f1", path: "a.ts", before: "a\n", after: "b\n" }];
  const instance = diffPrimitive({
    files,
    open: [],
    onKeep: (target) => kept.push(target),
    onOpenChange() {},
  });
  instance.api.keep("a.ts");
  assert.deepEqual(kept, [{ path: "a.ts", id: "f1" }]);
  assert.equal(instance.api.reveal("missing"), false);
  let requested;
  instance.setOptions({ files, open: [], onOpenChange: (open) => (requested = open) });
  assert.equal(instance.api.reveal("f1"), true);
  assert.deepEqual(requested, ["a.ts"]);
  instance.destroy();
});

test("an outer scroller marks the Diff, so its files don't scroll on their own", () => {
  const instance = diffPrimitive({ files: [], scroller: {} });
  assert.equal(instance.get().outerScroll, true);
  instance.setOptions({ files: [] });
  assert.equal(instance.get().outerScroll, false);
  instance.destroy();
});
