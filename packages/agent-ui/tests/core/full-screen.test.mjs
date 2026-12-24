import assert from "node:assert/strict";
import { test } from "node:test";
import { attachmentsPrimitive, previewFramePrimitive } from "@kind-ui/agent-ui/core";

test("full screen offers zoom only while it's over the window, steps through its levels and stops at their ends", () => {
  const frame = previewFramePrimitive({ src: "https://example.com" });
  const { api } = frame;
  assert.equal(typeof api.expand, "function");
  assert.equal(api.collapse, undefined);
  assert.equal(api.zoomIn, undefined);

  assert.equal(api.expand(), true);
  assert.equal(frame.get().expanded, true);
  assert.equal(api.expand, undefined);
  assert.equal(api.resetZoom, undefined, "at 100% there's nothing to reset");

  const zooms = [];
  while (api.zoomIn?.()) zooms.push(frame.get().zoom);
  assert.deepEqual(zooms, [1.25, 1.5, 2]);
  assert.equal(api.zoomIn, undefined, "2 is the last level");
  assert.equal(api.resetZoom(), true);
  assert.equal(frame.get().zoom, 1);
  while (api.zoomOut?.()) zooms.push(frame.get().zoom);
  assert.deepEqual(zooms.slice(3), [0.75, 0.5]);

  assert.equal(api.collapse(), true);
  assert.deepEqual(
    [frame.get().expanded, frame.get().zoom],
    [false, 1],
    "the page shows at its own size again",
  );
  frame.destroy();
});

test("zoom keys work only over the window, not from a text field or with a modifier", () => {
  const frame = previewFramePrimitive({ src: "https://example.com" });
  const key = (key, extra = {}) => {
    let prevented = false;
    frame.api.fullScreen.keydown({ key, target: null, preventDefault: () => (prevented = true), ...extra });
    return prevented;
  };
  assert.equal(key("+"), false);
  frame.api.expand();
  assert.equal(key("+"), true);
  assert.equal(frame.get().zoom, 1.25);
  assert.equal(key("+", { ctrlKey: true }), false);
  assert.equal(key("-"), true);
  assert.equal(key("-"), true);
  assert.equal(frame.get().zoom, 0.75);
  assert.equal(key("0"), true);
  assert.equal(frame.get().zoom, 1);
  frame.destroy();
});

test("Ctrl+wheel zooms smoothly within the levels' range", () => {
  const frame = previewFramePrimitive({ src: "https://example.com" });
  frame.api.expand();
  const wheel = (deltaY, ctrlKey = true) =>
    frame.api.fullScreen.wheel({ deltaY, ctrlKey, preventDefault() {} });
  wheel(-100, false);
  assert.equal(frame.get().zoom, 1, "a plain wheel scrolls");
  wheel(-20);
  assert.ok(frame.get().zoom > 1 && frame.get().zoom < 1.25);
  wheel(-10_000);
  assert.equal(frame.get().zoom, 2);
  frame.destroy();
});

test("Retry on a failed upload takes no second request until the host changes the item", () => {
  const retries = [];
  const failed = { id: "a", name: "a.png", error: "upload" };
  const attachments = attachmentsPrimitive({ items: [failed], onRetry: (id) => retries.push(id) });
  attachments.api.retry("a");
  attachments.api.retry("a");
  assert.deepEqual(retries, ["a"]);
  attachments.setOptions({
    items: [{ ...failed, error: undefined, progress: 10 }],
    onRetry: (id) => retries.push(id),
  });
  attachments.setOptions({ items: [failed], onRetry: (id) => retries.push(id) });
  attachments.api.retry("a");
  assert.deepEqual(retries, ["a", "a"]);
  attachments.destroy();
});
