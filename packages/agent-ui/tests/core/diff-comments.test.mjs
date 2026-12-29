import assert from "node:assert/strict";
import { test } from "node:test";
import { createDiffController, diffPrimitive } from "@kind-ui/agent-ui/core";
import { keep } from "@ui-sdk/core/renderer";

const numbered = (count, edit) =>
  `${Array.from({ length: count }, (_, i) => (i + 1 === edit ? `edited ${i + 1}` : `line ${i + 1}`)).join("\n")}\n`;
// Line 10 edited, with a run of unchanged lines folded on each side.
const file = { path: "a.ts", before: numbered(20), after: numbered(20, 10) };
const thread = (id, side, line, more = {}) => ({
  id,
  path: "a.ts",
  side,
  line,
  comments: [{ id: `${id}-1`, body: `about ${side} ${line}` }],
  ...more,
});

// Comment code loads on first use.
const loaded = () => new Promise((resolve) => setTimeout(resolve, 0));

const mount = async (options) => {
  const instance = diffPrimitive({ files: [file], ...options });
  while (!instance.api.comments) await loaded();
  return instance;
};

// The file's rows as drawn: lines by sign and text, a thread by its title, the composer by its label.
const drawn = (instance) => {
  const state = instance.get();
  const signs = { add: "+", remove: "-", context: " " };
  const line = (key) => {
    const view = state.lines[key];
    if (view.kind === "collapsed") return view.show;
    if (view.kind === "empty") return "";
    return `${signs[view.kind]}${view.text}${view.selected ? " *" : ""}`;
  };
  return state.tables["a.ts"].map(({ kind, key }) => {
    if (kind === "thread") return `[${state.threads[key].title}]`;
    if (kind === "composer") return `[${state.composer.label}]`;
    if (kind === "pair") return `${line(`${key}|old`)} | ${line(`${key}|new`)}`;
    return line(key);
  });
};

const keyOf = (instance, text) =>
  Object.entries(instance.get().lines).find(([, view]) => view.text === text && view.kind !== "remove")?.[0];

test("without threads or onComment, nothing about comments is drawn", () => {
  const instance = diffPrimitive({ files: [file] });
  const state = instance.get();
  assert.equal(state.canComment, false);
  assert.deepEqual(state.threads, {});
  assert.ok(state.tables["a.ts"].every(({ kind }) => kind === "line"));
  instance.destroy();
});

test("file threads are not outdated and accept replies without line coordinates", async () => {
  const drafts = [];
  const instance = await mount({
    threads: [{ id: "file", path: file.path, comments: [{ id: "1", body: "Check the file." }] }],
    onComment: (draft) => drafts.push(draft),
  });
  const view = instance.get().threads["a.ts#t:file"];
  assert.equal(view.title, "File comment");
  assert.equal(view.outdated, false);
  assert.equal(drawn(instance)[0], "[File comment]");
  await instance.api.reply("file", "Done");
  assert.deepEqual(drafts, [{ path: "a.ts", threadId: "file", body: "Done" }]);
  instance.destroy();
});

test("a host editor can write and submit a file comment through the controller", async () => {
  const drafts = [];
  const controller = createDiffController();
  const instance = await mount({ controller, onComment: (draft) => drafts.push(draft) });
  keep(instance);
  instance.api.comments.pressFile(file.path);
  controller.writeComment("**File review**");
  controller.submitComment();
  assert.deepEqual(drafts, [{ path: "a.ts", body: "**File review**" }]);
  instance.destroy();
});

test("a file comment opens after a controlled disclosure and cannot submit after it closes", async () => {
  const drafts = [];
  let requested;
  const options = {
    onComment: (draft) => drafts.push(draft),
    onOpenChange: (open) => {
      requested = open;
    },
  };
  const instance = await mount({ ...options, open: [] });
  instance.api.pressFileComment(file.path);
  assert.deepEqual(requested, [file.path]);
  assert.equal(instance.get().composer, null);
  instance.setOptions({ ...options, files: [file], open: requested });
  assert.equal(instance.get().composer?.label, "Comment on file");
  instance.api.writeComment("Unsent");
  instance.setOptions({ ...options, files: [file], open: [] });
  instance.api.submitComment();
  assert.deepEqual(drafts, []);
  instance.destroy();
});

test("comment edits and deletes are delegated to the host", async () => {
  const calls = [];
  const review = thread("review", "new", 10);
  review.comments[0].canEdit = true;
  review.comments[0].canDelete = true;
  const instance = await mount({
    threads: [review],
    onEditComment: (edit) => calls.push(edit),
    onDeleteComment: (target) => calls.push(target),
  });

  test("switching edits in one thread gives a custom editor a new composer and initial value", async () => {
    const review = thread("review", "new", 10, {
      comments: [
        { id: "first", body: "First", canEdit: true },
        { id: "second", body: "Second", canEdit: true },
      ],
    });
    const instance = await mount({ threads: [review], onEditComment() {} });
    const comments = instance.api.comments;
    comments.openEdit("a.ts#t:review/first");
    const first = instance.get().composer?.key;
    comments.openEdit("a.ts#t:review/second");
    assert.notEqual(instance.get().composer?.key, first);
    assert.equal(comments.input().defaultValue, "Second");
    instance.destroy();
  });
  const key = "a.ts#t:review/review-1";
  instance.api.comments.openEdit(key);
  assert.equal(instance.api.comments.commentText(), "about new 10");
  instance.api.writeComment("Updated review");
  instance.api.submitComment();
  await loaded();
  instance.api.comments.deleteComment(key);
  await loaded();
  assert.deepEqual(calls, [
    { path: "a.ts", threadId: "review", commentId: "review-1", body: "Updated review" },
    { path: "a.ts", threadId: "review", commentId: "review-1" },
  ]);
  assert.equal(instance.get().comments[key].body, "about new 10");
  instance.destroy();
});

test("comment words come from messages", async () => {
  const review = thread("review", "new", 10, { side: undefined, line: undefined });
  review.comments[0].canEdit = true;
  const messages = {
    diff: {
      fileComment: "Commentaire de fichier",
      editComment: "Modifier le commentaire",
      save: "Enregistrer",
    },
  };
  const instance = await mount({ threads: [review], messages, onEditComment() {} });
  const key = "a.ts#t:review";
  assert.equal(instance.get().threads[key].title, "Commentaire de fichier");
  instance.api.comments.openEdit(`${key}/review-1`);
  assert.equal(instance.get().composer.label, "Modifier le commentaire");
  instance.destroy();
});

test("a thread sits under its line, on the side its numbers count in", async () => {
  const instance = await mount({
    threads: [thread("t1", "new", 10), thread("t2", "old", 10), thread("t3", "old", 12)],
  });
  assert.deepEqual(drawn(instance).slice(1, 10), [
    " line 7",
    " line 8",
    " line 9",
    "-line 10",
    "[Old line 10]",
    "+edited 10",
    "[Line 10]",
    " line 11",
    " line 12",
  ]);
  assert.equal(drawn(instance)[10], "[Old line 12]");
  instance.setOptions({ files: [file], threads: [thread("t1", "new", 10)], view: { layout: "split" } });
  await loaded();
  assert.deepEqual(drawn(instance).slice(4, 6), ["-line 10 | +edited 10", "[Line 10]"]);
  instance.destroy();
});

test("a thread on a folded line opens its run, and one outside the diff shows first as outdated", async () => {
  const instance = await mount({ threads: [thread("t1", "new", 18), thread("t2", "new", 40)] });
  const rows = drawn(instance);
  assert.equal(rows[0], "[Line 40]");
  assert.equal(instance.get().threads["a.ts#t:t2"].status, "Outdated");
  assert.ok(!rows.includes("Show 7 lines"));
  assert.equal(rows[rows.indexOf(" line 18") + 1], "[Line 18]");
  assert.equal(instance.get().files["a.ts"].comments, "2 comments");
  instance.destroy();
});

test("a resolved thread starts folded and opens on its toggle", async () => {
  const instance = await mount({ threads: [thread("t1", "new", 10, { resolved: true })] });
  const key = "a.ts#t:t1";
  assert.equal(instance.get().threads[key].collapsed, true);
  assert.equal(instance.get().threads[key].status, "Resolved");
  instance.api.comments.toggleThread(key);
  assert.equal(instance.get().threads[key].collapsed, false);
  instance.destroy();
});

test("pressing a line opens the composer under it, and Shift extends the range on its side", async () => {
  const comments = [];
  const instance = await mount({ onComment: (comment, details) => comments.push([comment, details.reason]) });
  assert.equal(instance.get().canComment, true);
  instance.api.comments.pressLine(keyOf(instance, "line 8"));
  assert.equal(instance.get().composer.label, "Comment on line 8");
  instance.api.comments.pressLine(keyOf(instance, "edited 10"), { shiftKey: true });
  assert.deepEqual(drawn(instance).slice(2, 8), [
    " line 8 *",
    " line 9 *",
    "-line 10 *",
    "+edited 10 *",
    "[Comment on lines 8 to 10]",
    " line 11",
  ]);
  instance.api.comments.writeComment("Rename `x`");
  instance.api.comments.submitComment();
  assert.deepEqual(comments, [
    [{ path: "a.ts", side: "new", line: 10, startLine: 8, body: "Rename `x`" }, "imperative"],
  ]);
  instance.destroy();
});

test("a sent comment closes the composer once its promise resolves, and a failed one keeps its text", async () => {
  let settle;
  const instance = await mount({
    onComment: () =>
      new Promise((resolve, reject) => {
        settle = { resolve, reject };
      }),
  });
  instance.api.comments.pressLine(keyOf(instance, "line 9"));
  instance.api.comments.writeComment("Why?");
  instance.api.comments.submitComment();
  assert.equal(instance.get().composer.working, true);
  settle.reject(new Error("offline"));
  await loaded();
  assert.equal(instance.get().composer.error, "Couldn't add comment");
  assert.equal(instance.api.comments.commentText(), "Why?");
  instance.api.comments.submitComment();
  settle.resolve();
  await loaded();
  assert.equal(instance.get().composer, null);
  assert.ok(Object.values(instance.get().lines).every((line) => !line.selected));
  instance.destroy();
});

test("Escape closes the composer, and opening it on the same lines brings the draft back", async () => {
  const instance = await mount({ onComment() {} });
  const key = keyOf(instance, "line 9");
  instance.api.comments.pressLine(key);
  instance.api.comments.writeComment("Draft");
  instance.api.comments.closeComposer();
  assert.equal(instance.get().composer, null);
  instance.api.comments.pressLine(key);
  assert.equal(instance.api.comments.commentText(), "Draft");
  instance.destroy();
});

test("a reply opens under its thread and names it", async () => {
  const comments = [];
  const instance = await mount({
    threads: [thread("t1", "new", 9)],
    onComment: (comment) => comments.push(comment),
  });
  instance.api.comments.openReply("a.ts#t:t1");
  assert.deepEqual(drawn(instance).slice(3, 6), [" line 9", "[Line 9]", "[Reply on line 9]"]);
  instance.api.comments.writeComment("Fixed");
  instance.api.comments.submitComment();
  assert.deepEqual(comments, [{ path: "a.ts", side: "new", line: 9, threadId: "t1", body: "Fixed" }]);
  instance.destroy();
});

test("resolving stays locked until the host reports it", async () => {
  const calls = [];
  const threads = [thread("t1", "new", 9)];
  const instance = await mount({ threads, onResolve: (target) => calls.push(target) });
  const key = "a.ts#t:t1";
  instance.api.comments.resolveThread(key);
  instance.api.comments.resolveThread(key);
  assert.deepEqual(calls, [{ threadId: "t1", resolved: true }]);
  await loaded();
  assert.equal(instance.get().threads[key].working, true);
  instance.setOptions({ files: [file], threads: [{ ...threads[0], resolved: true }], onResolve() {} });
  assert.equal(instance.get().threads[key].working, false);
  assert.equal(instance.get().threads[key].collapsed, true);
  instance.destroy();
});

test("agents comment, reply and resolve by name", async () => {
  const sent = [];
  const instance = await mount({
    threads: [thread("t1", "new", 9)],
    onComment: (comment, details) => sent.push([comment, details.reason]),
    onResolve: (target) => sent.push(target),
  });
  instance.api.comment("a.ts", "old", 10, "Removed on purpose?");
  instance.api.reply("t1", "Yes");
  instance.api.resolve("t1");
  assert.equal(instance.api.reopen, undefined);
  assert.deepEqual(sent, [
    [{ path: "a.ts", side: "old", line: 10, body: "Removed on purpose?" }, "imperative"],
    [{ path: "a.ts", side: "new", line: 9, threadId: "t1", body: "Yes" }, "imperative"],
    { threadId: "t1", resolved: true },
  ]);
  instance.destroy();
});

test("closing the composer while it sends doesn't keep the sent text as a draft", async () => {
  let resolve;
  const instance = await mount({ onComment: () => new Promise((done) => (resolve = done)) });
  const key = keyOf(instance, "line 9");
  instance.api.comments.pressLine(key);
  instance.api.comments.writeComment("Why?");
  instance.api.comments.submitComment();
  instance.api.comments.closeComposer();
  resolve();
  await loaded();
  instance.api.comments.pressLine(key);
  assert.equal(instance.api.comments.commentText(), "");
  instance.destroy();
});

test("an agent's comment is pending until it settles, fails when it rejects, and needs a file in the diff", async () => {
  let reject;
  const calls = [];
  const instance = await mount({
    onComment: (comment) => {
      calls.push(comment.path);
      return new Promise((_, fail) => (reject = fail));
    },
  });
  const sent = instance.api.comment("a.ts", "new", 9, "Why?");
  assert.equal(instance.get().pending, true);
  reject(new Error("offline"));
  await assert.rejects(sent);
  assert.equal(instance.get().pending, false);
  await assert.rejects(instance.api.comment("nope.ts", "new", 1, "Why?"));
  assert.deepEqual(calls, ["a.ts"]);
  instance.destroy();
});

test("a selection whose first line folds away starts at its last line, not the file's top", async () => {
  const instance = await mount({ onComment() {} });
  instance.api.comments.pressLine(keyOf(instance, "line 12"));
  instance.api.comments.pressLine(keyOf(instance, "line 13"), { shiftKey: true });
  instance.setOptions({ files: [{ ...file, after: numbered(20, 16) }], onComment() {} });
  const selected = Object.values(instance.get().lines).filter((line) => line.selected);
  assert.deepEqual(
    selected.map((line) => line.text ?? line.show),
    ["line 13"],
  );
  instance.destroy();
});

test("an agent's resolve is pending from the call", async () => {
  const instance = await mount({ threads: [thread("t1", "new", 9)], onResolve: () => new Promise(() => {}) });
  instance.api.resolve("t1");
  assert.equal(instance.get().pending, true);
  instance.destroy();
});

test("a comment still sending can't be sent again from a reopened composer", async () => {
  let resolve;
  const calls = [];
  const instance = await mount({
    onComment: (comment) => {
      calls.push(comment.body);
      return new Promise((done) => (resolve = done));
    },
  });
  const key = keyOf(instance, "line 9");
  instance.api.comments.pressLine(key);
  instance.api.comments.writeComment("Why?");
  instance.api.comments.submitComment();
  instance.api.comments.closeComposer();
  instance.api.comments.pressLine(key);
  assert.equal(instance.get().composer.working, true);
  instance.api.comments.submitComment();
  assert.deepEqual(calls, ["Why?"]);
  resolve();
  await loaded();
  assert.equal(instance.get().composer, null);
  instance.destroy();
});

test("a comment sent after onComment is gone fails rather than reading as added", async () => {
  const instance = await mount({ onComment() {} });
  instance.api.comments.pressLine(keyOf(instance, "line 9"));
  instance.api.comments.writeComment("Why?");
  instance.setOptions({ files: [file] });
  instance.api.comments.submitComment();
  await loaded();
  assert.equal(instance.get().composer.error, "Couldn't add comment");
  instance.destroy();
});

test("the composer stops waiting for its Textarea after a while", async () => {
  const frames = [];
  const raf = globalThis.requestAnimationFrame;
  const caf = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (run) => frames.push(run);
  globalThis.cancelAnimationFrame = () => {};
  const instance = await mount({ onComment() {} });
  const element = {
    isConnected: true,
    contains: () => false,
    querySelector: () => null,
    getRootNode: () => ({ activeElement: null }),
    ownerDocument: { body: {} },
  };
  try {
    instance.api.comments.pressLine(keyOf(instance, "line 9"));
    instance.api.comments.bindComposer(element);
    let ran = 0;
    while (frames.length > 0 && ran < 2000) {
      frames.shift()();
      ran++;
    }
    assert.ok(ran < 2000, `still waiting after ${ran} frames`);
  } finally {
    globalThis.requestAnimationFrame = raf;
    globalThis.cancelAnimationFrame = caf;
    instance.destroy();
  }
});

test("startComment opens the composer on a line of a file named by its id, and the draft carries the id", async () => {
  const comments = [];
  const instance = diffPrimitive({
    files: [{ ...file, id: "file-1" }],
    onComment: (comment) => comments.push(comment),
  });
  while (!instance.api.comments) await loaded();
  assert.equal(instance.api.startComment("file-1", 99), false);
  assert.equal(instance.api.startComment("file-1", 3), true);
  assert.equal(instance.get().composer.label, "Comment on line 3");
  instance.api.writeComment("Why?");
  instance.api.submitComment();
  assert.deepEqual(comments, [{ path: "a.ts", fileId: "file-1", side: "new", line: 3, body: "Why?" }]);
  instance.destroy();
});
