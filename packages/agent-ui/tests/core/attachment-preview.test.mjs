import assert from "node:assert/strict";
import { test } from "node:test";
import { attachmentsPrimitive } from "@kind-ui/agent-ui/core";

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
