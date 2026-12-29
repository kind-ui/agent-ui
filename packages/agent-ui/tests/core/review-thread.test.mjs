import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewThreadPrimitive } from "@kind-ui/agent-ui/core";

const thread = (resolved = false) => ({
  id: "t1",
  title: "src/cache.ts, line 12",
  resolved,
  comments: [
    { id: "c1", body: "Why a map?", author: { id: "a", name: "Ada" } },
    { id: "c2", body: "For lookups.", author: { id: "b", name: "Bo" }, canEdit: true, canDelete: true },
  ],
});

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

test("shows the thread's words and folds a resolved one", () => {
  const open = reviewThreadPrimitive({ thread: thread() });
  assert.equal(open.get().title, "src/cache.ts, line 12");
  assert.equal(open.get().count, "2 comments");
  assert.equal(open.get().collapsed, false);
  assert.deepEqual(open.get().order, ["c1", "c2"]);
  assert.equal(open.get().comments.c2.author, "Bo");
  // Without onEditComment, a comment can't be edited.
  assert.equal(open.get().comments.c2.canEdit, false);
  open.destroy();

  const resolved = reviewThreadPrimitive({ thread: thread(true) });
  assert.equal(resolved.get().collapsed, true);
  assert.equal(resolved.get().status, "Resolved");
  assert.equal(typeof resolved.api.expand, "function");
  assert.equal(resolved.api.collapse, undefined);
  resolved.destroy();
});

test("a reply locks while the host takes it and closes once it's added", async () => {
  const sent = deferred();
  const replies = [];
  const instance = reviewThreadPrimitive({
    thread: thread(),
    onReply: (body, details) => {
      replies.push([body, details.reason]);
      return sent.promise;
    },
  });
  const done = instance.api.reply("Makes sense");
  assert.deepEqual(replies, [["Makes sense", "imperative"]]);
  assert.equal(instance.get().sending, true);
  assert.equal(instance.api.reply, undefined);
  sent.resolve();
  await done;
  assert.equal(instance.get().sending, false);
  assert.equal(instance.get().composer, null);
  instance.destroy();
});

test("a failed reply keeps the reply open with an error", async () => {
  const instance = reviewThreadPrimitive({
    thread: thread(),
    onReply: () => Promise.reject(new Error("no")),
  });
  await assert.rejects(instance.api.reply("Hm"));
  assert.equal(instance.get().composer?.error, "Couldn't add reply");
  assert.equal(instance.get().sending, false);
  instance.destroy();
});

test("resolve stays locked until the host changes resolved, then folds", async () => {
  const calls = [];
  const options = { thread: thread(), onResolve: (resolved) => calls.push(resolved) };
  const instance = reviewThreadPrimitive(options);
  await instance.api.resolve();
  assert.deepEqual(calls, [true]);
  assert.equal(instance.get().resolving, true);
  assert.equal(instance.get().status, "Resolving…");
  assert.equal(instance.api.resolve, undefined);
  instance.setOptions({ ...options, thread: thread(true) });
  assert.equal(instance.get().resolving, null);
  assert.equal(instance.get().collapsed, true);
  assert.equal(typeof instance.api.reopen, "function");
  instance.destroy();
});

test("a failed resolve unlocks with an error", async () => {
  const instance = reviewThreadPrimitive({
    thread: thread(),
    onResolve: () => Promise.reject(new Error("no")),
  });
  await assert.rejects(instance.api.resolve());
  assert.equal(instance.get().resolving, null);
  assert.equal(instance.get().error, "Couldn't resolve");
  instance.destroy();
});

test("edits and deletes a comment it may", async () => {
  const edits = [];
  const deleted = [];
  const instance = reviewThreadPrimitive({
    thread: thread(),
    onEditComment: (edit) => edits.push(edit),
    onDeleteComment: (id) => deleted.push(id),
  });
  assert.equal(instance.get().comments.c2.canEdit, true);
  assert.equal(instance.get().comments.c1.canEdit, false);
  instance.api.internal.edit("c2");
  assert.equal(instance.get().composer?.editing, "c2");
  instance.api.internal.write("For fast lookups.");
  instance.api.internal.submit();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(edits, [{ commentId: "c2", body: "For fast lookups." }]);
  instance.api.internal.remove("c2");
  assert.deepEqual(deleted, ["c2"]);
  instance.destroy();
});
