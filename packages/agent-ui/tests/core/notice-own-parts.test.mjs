import assert from "node:assert/strict";
import { test } from "node:test";
import { noticePrimitive } from "@kind-ui/agent-ui/core";

const slots = noticePrimitive.slots;

test("a heading shows the title without a label, and names the notice", () => {
  const heading = { rich: true };
  const notice = noticePrimitive({ heading });
  try {
    const state = notice.get();
    assert.equal(slots.title.present(state, notice.part("title")), true);
    assert.deepEqual(slots.title.state(state, notice.part("title")), { label: "", heading });
    assert.match(slots.root.attrs(state, notice.part("root"))["aria-labelledby"], /-title$/);
  } finally {
    notice.destroy();
  }
});

test("without a label or heading there's no title", () => {
  const notice = noticePrimitive({});
  try {
    const state = notice.get();
    assert.equal(slots.title.present(state, notice.part("title")), false);
    assert.equal(slots.root.attrs(state, notice.part("root"))["aria-labelledby"], undefined);
  } finally {
    notice.destroy();
  }
});

test("an icon of the host's replaces the status mark, and the variant still names it", () => {
  const icon = { svg: true };
  const notice = noticePrimitive({ variant: "warning", icon });
  try {
    const state = notice.get();
    const attrs = slots.icon.attrs(state, notice.part("icon"));
    assert.equal(attrs["data-status-mark"], undefined);
    assert.equal(attrs["data-status"], undefined);
    assert.equal(attrs["data-own-icon"], "");
    assert.equal(attrs["aria-label"], "Warning");
    assert.deepEqual(slots.icon.state(state, notice.part("icon")), { icon });
  } finally {
    notice.destroy();
  }
});
