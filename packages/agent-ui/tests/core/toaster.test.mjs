import assert from "node:assert/strict";
import { test } from "node:test";
import { threadListPrimitive, toastAdapter, toastRegionQueue } from "@kind-ui/agent-ui/core";
import { createToaster } from "@ui-sdk/core/toast";

// An app's own toast manager, as a component's toasts reach it.
const manager = () => {
  const calls = [];
  const toasts = new Map();
  const listeners = new Set();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  let next = 0;
  const adapter = {
    add: (toast) => {
      const id = toast.id ?? `t${++next}`;
      calls.push(["add", id]);
      toasts.set(id, { ...toast, id });
      notify();
      return id;
    },
    update: (id, toast) => {
      calls.push(["update", id]);
      if (!toasts.has(id)) return false;
      toasts.set(id, { ...toasts.get(id), ...toast });
      notify();
      return true;
    },
    close: (id) => {
      calls.push(["close", id]);
      toasts.delete(id);
      notify();
    },
    toasts: () => [...toasts.values()].reverse(),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return { adapter, calls, toasts };
};
const thread = (id, extra = {}) => ({ id, title: id, updatedAt: "2026-11-18T10:00:00Z", ...extra });

test("Thread List raises, updates and closes its toasts through an app's own manager", () => {
  const { adapter, calls, toasts } = manager();
  const set = (extra) => list.setOptions({ toaster: adapter, threads: [thread("Deploy", extra)] });
  const list = threadListPrimitive({ toaster: adapter, threads: [thread("Deploy", { status: "running" })] });
  set({ status: "awaiting-approval" });
  assert.equal(toasts.get("kind-thread-Deploy").title, "Deploy needs approval");
  set({ status: "complete" });
  assert.equal(toasts.get("kind-thread-Deploy").title, "Deploy finished");
  // The person closed it in the app; the next change adds it again.
  toasts.clear();
  set({ status: "error" });
  assert.equal(toasts.get("kind-thread-Deploy").title, "Deploy failed");
  set({ status: "running" });
  // Running again closes any toast the thread had, even one an earlier list raised.
  assert.deepEqual(calls.slice(1), [
    ["add", "kind-thread-Deploy"],
    ["update", "kind-thread-Deploy"],
    ["update", "kind-thread-Deploy"],
    ["add", "kind-thread-Deploy"],
    ["close", "kind-thread-Deploy"],
  ]);
});

test("a UI SDK queue becomes an adapter whose promise turns its loading toast into the result", async () => {
  const shown = new Map();
  const queue = (title, options) => {
    shown.set(options.id ?? "auto", { ...shown.get(options.id), title, ...options });
    return options.id ?? "auto";
  };
  queue.dismiss = (id) => void shown.delete(id);
  const adapter = toastAdapter(queue);
  assert.equal(toastAdapter(queue), adapter);
  const id = adapter.promise(Promise.resolve(3), {
    loading: { title: "Saving" },
    success: (count) => ({ title: `Saved ${count}` }),
  });
  assert.equal(shown.get(id).type, "loading");
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(shown.get(id).title, "Saved 3");
  assert.equal(shown.get(id).type, "success");
  adapter.close(id);
  assert.equal(shown.size, 0);
});

test("a Toaster shows an app's toasts while a region follows them, and closing one closes it in the app", async () => {
  const { adapter, toasts } = manager();
  adapter.add({ id: "a", title: "First" });
  const queue = toastRegionQueue(adapter, createToaster);
  assert.equal(toastRegionQueue(adapter, createToaster), queue);
  assert.equal(toastRegionQueue(undefined, createToaster), undefined);
  // Nothing is mirrored until a region follows the queue, and then only after it has attached.
  assert.deepEqual(queue.toasts(), []);
  const stop = queue.subscribe(() => {});
  assert.deepEqual(queue.toasts(), []);
  await Promise.resolve();
  assert.deepEqual(
    queue.toasts().map((toast) => toast.title),
    ["First"],
  );
  adapter.add({ id: "b", title: "Second" });
  adapter.update("a", { title: "First, changed" });
  assert.deepEqual(
    queue.toasts().map((toast) => toast.title),
    ["Second", "First, changed"],
  );
  adapter.close("b");
  assert.deepEqual(
    queue.toasts().map((toast) => toast.id),
    ["a"],
  );
  queue.dismiss("a");
  // UI SDK keeps a toast a moment while it leaves, then tells the app.
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.equal(toasts.size, 0);
  stop();
  adapter.add({ id: "c", title: "Unfollowed" });
  assert.deepEqual(queue.toasts(), []);
});

test("a Toaster follows toasts an app edits in place or replaces, and an app's own close calls nothing back", async () => {
  const listeners = new Set();
  let items = [];
  const dismissed = [];
  const set = (next) => {
    items = next;
    for (const listener of listeners) listener();
  };
  const source = {
    add: () => "",
    update: () => true,
    close: () => {},
    toasts: () => items,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const queue = toastRegionQueue(source, createToaster);
  const stop = queue.subscribe(() => {});
  const toast = {
    id: "a",
    title: "Uploading",
    description: "3 files",
    action: { label: "Cancel", onAction: () => {} },
    onDismiss: (details) => dismissed.push(details.reason),
  };
  set([toast]);
  await Promise.resolve();
  toast.title = "Still uploading";
  set(items);
  assert.equal(queue.toasts()[0].title, "Still uploading");
  set([{ id: "a", title: "Uploaded", onDismiss: toast.onDismiss }]);
  const [shown] = queue.toasts();
  assert.equal(shown.title, "Uploaded");
  assert.equal(shown.description, undefined);
  assert.equal(shown.action, undefined);
  set([]);
  await new Promise((resolve) => setTimeout(resolve, 400));
  assert.deepEqual(dismissed, []);
  stop();
});
