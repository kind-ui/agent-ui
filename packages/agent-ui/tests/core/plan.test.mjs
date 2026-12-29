import assert from "node:assert/strict";
import { test } from "node:test";
import { planPrimitive } from "@kind-ui/agent-ui/core";

const items = (...ids) => ids.map((id) => ({ id, status: "pending", title: id }));
const tick = () => new Promise((resolve) => setTimeout(resolve));

test("a resolved accept marks this plan accepted, and a new plan offers Accept again", async () => {
  const options = { items: items("a", "b"), onAccept: () => Promise.resolve() };
  const plan = planPrimitive(options);
  plan.api.accept();
  await tick();
  assert.equal(plan.get().accepted, true);
  assert.equal(plan.api.accept, undefined);
  plan.setOptions({ ...options, items: items("c") });
  assert.equal(plan.get().accepted, false);
  assert.equal(typeof plan.api.accept, "function");
});

test("an accept of an earlier plan doesn't count for the one that replaced it", async () => {
  let resolve;
  const options = { items: items("a"), onAccept: () => new Promise((r) => (resolve = r)) };
  const plan = planPrimitive(options);
  plan.api.accept();
  plan.setOptions({ ...options, items: items("b") });
  resolve();
  await tick();
  assert.equal(plan.get().accepted, false);
});

test("the host's accepted wins, and leaving it out again falls back to the call", () => {
  const options = { items: items("a"), onAccept: () => {} };
  const plan = planPrimitive({ ...options, accepted: true });
  assert.equal(plan.get().accepted, true);
  plan.setOptions(options);
  assert.equal(plan.get().accepted, false);
});

test("a plan that isn't collapsible always shows its items under a plain header", () => {
  const { slots } = planPrimitive;
  const plan = planPrimitive({ items: items("a", "b"), collapsible: false, defaultOpen: false });
  const state = plan.get();
  assert.equal(state.open, true);
  assert.equal(slots.trigger.present(state, plan.part("trigger")), false);
  assert.equal(slots.header.present(state, plan.part("header")), true);
  assert.equal(slots.content.attrs(state, plan.part("content")).hidden, undefined);
  assert.equal(plan.api.collapse(), false);
  assert.equal(plan.api.toggle(), false);
  assert.equal(plan.get().open, true);
  plan.setOptions({ items: items("a", "b") });
  assert.equal(slots.trigger.present(plan.get(), plan.part("trigger")), true);
  assert.equal(slots.header.present(plan.get(), plan.part("header")), false);
  assert.equal(plan.api.collapse(), true);
  plan.destroy();
});

test("a plan written as markdown reads as complete, shows its body and no count", () => {
  const { slots } = planPrimitive;
  const plan = planPrimitive({ body: "1. Read the code\n2. Fix it" });
  const state = plan.get();
  assert.equal(state.status, "complete");
  assert.equal(slots.body.present(state, plan.part("body")), true);
  assert.deepEqual(slots.body.state(state, plan.part("body")), {
    body: "1. Read the code\n2. Fix it",
    streaming: false,
  });
  assert.equal(slots.meta.present(state, plan.part("meta")), false);
  assert.equal(slots.list.present(state, plan.part("list")), false);
  plan.setOptions({ body: "1. Read", status: "running" });
  assert.equal(slots.body.state(plan.get(), plan.part("body")).streaming, true);
  plan.setOptions({ items: items("a") });
  assert.equal(plan.get().status, "pending");
  assert.equal(slots.body.present(plan.get(), plan.part("body")), false);
  assert.equal(slots.meta.present(plan.get(), plan.part("meta")), true);
});
