import assert from "node:assert/strict";
import { test } from "node:test";
import { toastRemovals } from "@kind-ui/agent-ui/core";

const tick = () => new Promise((resolve) => queueMicrotask(resolve));

test("toastRemovals reports a toast once its element has left the page", async () => {
  const removed = [];
  const removals = toastRemovals(() => (id) => removed.push(id));
  removals.mount("a");
  removals.unmount("a");
  assert.deepEqual(removed, []);
  await tick();
  assert.deepEqual(removed, ["a"]);
});

test("toastRemovals keeps a toast mounted again in the same task", async () => {
  const removed = [];
  const removals = toastRemovals(() => (id) => removed.push(id));
  removals.mount("a");
  removals.unmount("a");
  removals.mount("a");
  await tick();
  assert.deepEqual(removed, []);
  removals.unmount("a");
  await tick();
  assert.deepEqual(removed, ["a"]);
});

test("toastRemovals reads the newest callback when it reports", async () => {
  const removed = [];
  let onRemove;
  const removals = toastRemovals(() => onRemove);
  removals.mount("a");
  removals.unmount("a");
  onRemove = (id) => removed.push(id);
  await tick();
  assert.deepEqual(removed, ["a"]);
});
