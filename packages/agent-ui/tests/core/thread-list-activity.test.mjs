import assert from "node:assert/strict";
import { test } from "node:test";
import { threadListPrimitive } from "@kind-ui/agent-ui/core";

// A toast queue that merges an update over the toast with its id, as UI SDK's does.
const queue = () => {
  const toasts = new Map();
  const toaster = (title, options) => {
    toasts.set(options.id, { ...toasts.get(options.id), title, ...options });
    return options.id;
  };
  toaster.dismiss = (id) => void toasts.delete(id);
  return { toaster, toasts };
};
const thread = (id, extra = {}) => ({ id, title: id, updatedAt: "2026-11-18T10:00:00Z", ...extra });
const rowKeys = (list) => list.get().rows.map((row) => row.key);

test("a toast's Open selects a thread that has no row, like one folded under Done", () => {
  const { toaster, toasts } = queue();
  const selected = [];
  const threads = [
    thread("Newer", { status: "complete", updatedAt: "2026-11-18T11:00:00Z" }),
    thread("Older", { status: "running" }),
  ];
  const options = {
    groupBy: "status",
    now: "2026-11-18",
    toaster,
    onSelect: (id) => void selected.push(id),
  };
  const list = threadListPrimitive({ ...options, threads });
  list.setOptions({ ...options, threads: [threads[0], { ...threads[1], status: "complete" }] });
  assert.ok(!rowKeys(list).includes("Older"));
  toasts.get("kind-thread-Older").action.onAction();
  assert.deepEqual(selected, ["Older"]);
});

test("a waiting toast's words are gone from what replaces it, and it goes once there's nothing to say", () => {
  const { toaster, toasts } = queue();
  const set = (extra) => list.setOptions({ toaster, threads: [thread("Deploy", extra)] });
  const list = threadListPrimitive({ toaster, threads: [thread("Deploy", { status: "running" })] });
  set({ status: "awaiting-approval", summary: "Run `npm publish`?" });
  assert.equal(toasts.get("kind-thread-Deploy").description, "Run npm publish?");
  set({ status: "complete" });
  assert.equal(toasts.get("kind-thread-Deploy").title, "Deploy finished");
  assert.equal(toasts.get("kind-thread-Deploy").description, undefined);

  set({ status: "awaiting-input" });
  set({});
  assert.equal(toasts.size, 0);
});

test("a failed Undo leaves the thread archived", async () => {
  const { toaster, toasts } = queue();
  const list = threadListPrimitive({
    toaster,
    now: "2026-11-18",
    threads: [thread("Alpha")],
    onArchive: () => Promise.resolve(),
    onUnarchive: () => Promise.reject(new Error("offline")),
  });
  list.api.archive("Alpha");
  assert.deepEqual(rowKeys(list), []);
  await assert.rejects(
    toasts.get("kind-thread-archived-Alpha").action.onAction(undefined, { source: "mouse" }),
  );
  assert.deepEqual(rowKeys(list), []);
});

test("a list that leaves, or changes toasters, takes its waiting toasts with it", () => {
  const first = queue();
  const second = queue();
  const threads = (status) => [thread("Deploy", { status })];
  const list = threadListPrimitive({ toaster: first.toaster, threads: threads("running") });
  list.setOptions({ toaster: first.toaster, threads: threads("awaiting-input") });
  list.setOptions({ toaster: second.toaster, threads: threads("awaiting-input") });
  assert.equal(first.toasts.size, 0);

  list.setOptions({ toaster: second.toaster, threads: threads("running") });
  list.setOptions({ toaster: second.toaster, threads: threads("awaiting-input") });
  assert.equal(second.toasts.size, 1);
  list.destroy();
  assert.equal(second.toasts.size, 0);
});

test("an earlier archive that fails late doesn't undo a later one", async () => {
  const { toaster, toasts } = queue();
  const failures = [];
  const options = {
    toaster,
    now: "2026-11-18",
    threads: [thread("Alpha")],
    onArchive: () => new Promise((_, reject) => failures.push(reject)),
    onUnarchive: () => {},
  };
  const list = threadListPrimitive(options);
  list.api.archive("Alpha");
  // The host applies it, then brings the thread back before its call settles.
  list.setOptions({ ...options, threads: [thread("Alpha", { archived: true })] });
  list.setOptions(options);
  list.api.archive("Alpha");
  failures[0](new Error("offline"));
  await new Promise(setImmediate);
  assert.deepEqual(rowKeys(list), []);
  assert.ok(toasts.has("kind-thread-archived-Alpha"));
});

test("reordering alone still offers a row menu, for Move up and Move down", () => {
  const threads = [thread("a", { pinned: true }), thread("b", { pinned: true })];
  assert.equal(typeof threadListPrimitive({ threads, onReorder: () => {} }).api.menu.open, "function");
  assert.equal(threadListPrimitive({ threads }).api.menu.open, undefined);
});

test("archived rows offer only their available unarchive and delete actions", () => {
  const threads = [thread("a", { archived: true })];
  const list = threadListPrimitive({
    threads,
    view: "archived",
    onDelete: () => {},
    onUnarchive: () => {},
    onRename: () => {},
  });
  assert.equal(typeof list.api.menu.open, "function");
  assert.deepEqual(
    list.api.menuContentState(list.get()).actions.map(({ value }) => value),
    ["unarchive", "delete"],
  );
  list.setOptions({ threads, view: "archived", onDelete: () => {} });
  assert.deepEqual(
    list.api.menuContentState(list.get()).actions.map(({ value }) => value),
    ["delete"],
  );
  list.setOptions({ threads, view: "archived", onUnarchive: () => {} });
  assert.equal(list.api.menu.open, undefined);
  list.destroy();
});
