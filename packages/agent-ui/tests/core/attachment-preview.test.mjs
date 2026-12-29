import assert from "node:assert/strict";
import { test } from "node:test";
import { attachmentDetail, attachmentsPrimitive } from "@kind-ui/agent-ui/core";

test("attachment status fills the detail without hiding upload errors or progress", () => {
  const item = { id: "a", name: "notes.pdf", status: "Scanning" };
  assert.equal(attachmentDetail(item), "Scanning");
  assert.equal(attachmentDetail({ ...item, progress: 50 }), "Uploading 50%");
  assert.equal(attachmentDetail({ ...item, error: "upload" }), "Upload failed");
});

test("opening a chip only calls the current item's handler", () => {
  const opened = [];
  const item = { id: "a", name: "notes.pdf", onOpen: (id) => opened.push(id) };
  const instance = attachmentsPrimitive({ items: [item] });
  instance.api.openAttachment("missing");
  instance.api.openAttachment("a");
  instance.setOptions({ items: [{ id: "a", name: "notes.pdf" }] });
  assert.equal(instance.api.openAttachment, undefined);
  assert.deepEqual(opened, ["a"]);
});

test("a decorative thumbnail is only shown when it has pixels", () => {
  for (const [name, pending, loaded, event] of [
    ["image", { complete: true, naturalWidth: 0 }, { naturalWidth: 120 }, "load"],
    ["video", { readyState: 1, videoWidth: 120 }, { readyState: 2 }, "loadeddata"],
  ]) {
    const slot = attachmentsPrimitive.slots[name];
    assert.ok(slot, `${name} must track thumbnail readiness`);
    const attributes = new Set();
    const element = {
      ...pending,
      toggleAttribute: (name, present) => (present ? attributes.add(name) : attributes.delete(name)),
      removeAttribute: (name) => attributes.delete(name),
    };
    slot.bind(element);
    assert.equal(attributes.has("data-preview-ready"), false);

    Object.assign(element, loaded);
    slot.on[event]({ currentTarget: element });
    assert.equal(attributes.has("data-preview-ready"), true);

    slot.on.error({ currentTarget: element });
    assert.equal(attributes.has("data-preview-ready"), false);
  }
});
