import assert from "node:assert/strict";
import { test } from "node:test";
import { diffTool, turnChanges } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { harnessTools } from "@kind-ui/agent-ui/adapters/ai-sdk/harness";
import { decide, withDecisions } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
import { diffPrimitive, diffRows } from "@kind-ui/agent-ui/core";

const renderers = harnessTools();

let calls = 0;
const call = (name, input, extra = {}) => ({
  type: "step",
  id: `s${calls}`,
  step: {
    kind: "tool",
    status: "complete",
    call: {
      toolCallId: `c${calls++}`,
      name,
      dynamic: name === "fileChange",
      input: { state: "ready", value: input },
      ...extra,
    },
  },
});
const turn = (...parts) => ({ parts });
const SIGNS = { context: " ", add: "+", remove: "-" };
const changes = (file) =>
  diffRows(file).hunks.map((hunk) => hunk.rows.map((row) => SIGNS[row.kind] + row.text));

const edit = (path, old_string, new_string, extra) => call("edit", { path, old_string, new_string }, extra);
const patch = (body) => call("apply_patch", { input: `*** Begin Patch\n${body}*** End Patch\n` });

test("a path's edits and patches are one file, each call one change in call order, without line numbers", () => {
  const files = turnChanges(
    turn(
      edit(
        "src/a.ts",
        "const a = 1;\nconst b = 2;\nconst c = 3;",
        "const a = 1;\nconst b = 20;\nconst c = 3;",
      ),
      { type: "text", text: "Next, the guard." },
      edit("src/b.ts", "x", "y"),
      edit("src/a.ts", "return a;", "if (!a) return;\nreturn a;"),
      patch("*** Update File: src/a.ts\n@@\n-export { a };\n+export { a, b };\n"),
    ),
    renderers,
  );
  assert.deepEqual(
    files.map((file) => file.path),
    ["src/a.ts", "src/b.ts"],
  );
  const [a] = files;
  assert.equal(a.lineNumbers, false);
  assert.deepEqual(changes(a), [
    [" const a = 1;", "-const b = 2;", "+const b = 20;", " const c = 3;"],
    ["+if (!a) return;", " return a;"],
    ["-export { a };", "+export { a, b };"],
  ]);
  assert.equal(files[1].after, "y", "a path one call changed is that call's file");
});

test("a write replaces the calls before it on its path, and keeps its line numbers", () => {
  const [file] = turnChanges(
    turn(edit("notes.md", "old", "new"), call("write", { path: "notes.md", content: "# Notes\n\n- one\n" })),
    renderers,
  );
  assert.deepEqual(file, { path: "notes.md", before: "", after: "# Notes\n\n- one\n", streaming: false });
});

test("fileChange paths are listed with no changes, unless a Diff already has them", () => {
  const files = turnChanges(
    turn(
      patch("*** Update File: src/a.ts\n@@\n-a\n+b\n"),
      call("fileChange", { event: "modify", path: "src/a.ts" }),
      call("fileChange", { event: "delete", path: "src/old.ts" }),
      call("fileChange", { event: "rename", path: "src/c.ts" }),
    ),
    renderers,
  );
  assert.deepEqual(files.slice(1), [{ path: "src/old.ts", status: "deleted" }, { path: "src/c.ts" }]);
  assert.equal(files[0].after, "b");
});

test("a call still streaming marks its file streaming", () => {
  const streaming = edit("src/a.ts", "a", "b");
  streaming.step.call.input.state = "streaming";
  const [single] = turnChanges(turn(streaming), renderers);
  assert.equal(single.streaming, true);
  const [both] = turnChanges(turn(edit("src/a.ts", "x", "y"), streaming), renderers);
  assert.equal(both.streaming, true);
  assert.equal(changes(both).length, 2);
});

test("only calls a Diff renders count: a host's own diffTool does, a replaced preset and unapplied calls don't", () => {
  const host = {
    tools: {
      ...renderers.tools,
      edit: { heading: "Edit" },
      save: diffTool({ path: (input) => input.file, patch: (input) => input.diff }),
    },
    dynamic: renderers.dynamic,
  };
  const files = turnChanges(
    turn(
      edit("src/a.ts", "a", "b"),
      call("save", { file: "src/s.ts", diff: "--- a/src/s.ts\n+++ b/src/s.ts\n@@ -4,1 +4,1 @@\n-a\n+b\n" }),
      call(
        "write",
        { path: "denied.ts", content: "x" },
        { approval: { state: "responded", decision: { approved: false } } },
      ),
      call("write", { path: "asking.ts", content: "x" }, { approval: { state: "requested" } }),
      call("write", { path: "failed.ts", content: "x" }, { outcome: "error" }),
    ),
    host,
  );
  assert.deepEqual(
    files.map((file) => file.path),
    ["src/s.ts"],
  );
  assert.equal(files[0].lineNumbers, undefined, "a real patch keeps its line numbers");
});

test("a subagent's edits are the turn's too", () => {
  const agent = call("Agent", { description: "Fix it" });
  agent.step.parts = [edit("src/a.ts", "a", "b")];
  assert.deepEqual(
    turnChanges(turn(agent), renderers).map((file) => file.path),
    ["src/a.ts"],
  );
});

test("calls on one path with real line numbers keep them", () => {
  const save = diffTool({ path: (input) => input.file, patch: (input) => input.diff });
  const [file] = turnChanges(
    turn(
      call("save", { file: "a.ts", diff: "@@ -2,1 +2,1 @@\n-a\n+b\n" }),
      call("save", { file: "a.ts", diff: "@@ -9,1 +9,1 @@\n-c\n+d\n" }),
    ),
    { tools: { save } },
  );
  assert.equal(file.lineNumbers, undefined);
  assert.deepEqual(
    diffRows(file).hunks.map((hunk) => hunk.line),
    [2, 9],
  );
});

test("a merged path keeps the status and old path its first patch's headers gave", () => {
  const save = diffTool({ path: (input) => input.file, patch: (input) => input.diff });
  const files = turnChanges(
    turn(
      call("save", { file: "new.ts", diff: "--- /dev/null\n+++ b/new.ts\n@@ -0,0 +1,1 @@\n+a\n" }),
      edit("new.ts", "a", "b"),
      call("save", {
        file: "moved.ts",
        diff: "diff --git a/old.ts b/moved.ts\nrename from old.ts\nrename to moved.ts\n",
      }),
      edit("moved.ts", "x", "y"),
      edit("gone.ts", "x", "y"),
      call("save", { file: "gone.ts", diff: "--- a/gone.ts\n+++ /dev/null\n@@ -1,1 +0,0 @@\n-y\n" }),
    ),
    { tools: { ...renderers.tools, save } },
  );
  assert.deepEqual(
    files.map(({ path, status, oldPath }) => [path, status, oldPath]),
    [
      ["new.ts", "added", undefined],
      ["moved.ts", "renamed", "old.ts"],
      ["gone.ts", "deleted", undefined],
    ],
  );
});

test("a merged file's highlighting lands on its own lines, though its changes number the same ones", async () => {
  const [file] = turnChanges(
    turn(edit("a.ts", "const a = 1;", "const a = 2;"), edit("a.ts", "return x;", "return y;")),
    renderers,
  );
  const highlight = (code) =>
    Promise.resolve(
      code
        .split("\n")
        .flatMap((line, i) => [i ? { content: "\n" } : [], { content: line, color: "red" }].flat()),
    );
  const diff = diffPrimitive({ files: [file], highlight });
  // Lines are asked for once their viewport is in the page.
  diff.api.bindViewport({}, "a.ts");
  await new Promise((resolve) => setImmediate(resolve));
  const { lines, tables } = diff.get();
  const shown = tables["a.ts"]
    .filter((row) => row.kind === "line")
    .map(({ key }) => lines[key].pieces.map((piece) => piece.text).join(""));
  assert.deepEqual(shown, ["const a = 1;", "const a = 2;", "return x;", "return y;"]);
  assert.ok(
    lines[tables["a.ts"][1].key].pieces.every((piece) => piece.color === "red"),
    "highlighted",
  );
});

test("a turn row's decisions show on its files: a file's, a change's, and every undecided one for all", () => {
  const files = [
    { path: "a.ts", before: "1\n", after: "2\n" },
    { path: "b.ts", before: "1\n", after: "2\n", decision: "undone" },
    { path: "c.ts", before: "1\n", after: "2\n" },
  ];
  assert.equal(withDecisions(files, {}), files);
  let decided = decide({}, files, { path: "a.ts", change: 1 }, "kept");
  assert.deepEqual(withDecisions(files, decided)[0].changes?.[1], { decision: "kept" });
  decided = decide(decided, files, {}, "kept");
  const shown = withDecisions(files, decided);
  assert.deepEqual(
    shown.map((file) => file.decision),
    ["kept", "undone", "kept"],
  );
  // A file the host already decided keeps the host's decision.
  assert.equal(withDecisions(files, { "b.ts": "kept" })[1].decision, "undone");
});
