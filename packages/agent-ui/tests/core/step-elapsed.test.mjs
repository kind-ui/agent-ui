import assert from "node:assert/strict";
import { test } from "node:test";
import { stepPrimitive, subagentPrimitive, toolPrimitive } from "@kind-ui/agent-ui/core";

test("running steps tick from the host timestamp only while mounted", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 10_000 });
  const startedAt = "1970-01-01T00:00:06Z";
  for (const primitive of [stepPrimitive, toolPrimitive, subagentPrimitive]) {
    const options = { status: "running", startedAt };
    const step = primitive(options);
    const attrs = new Map();
    const meta = {
      setAttribute: (name, value) => attrs.set(name, value),
      removeAttribute: (name) => attrs.delete(name),
    };
    const elapsed = () => attrs.get("data-elapsed") ?? "";
    const stop = step.api.bindElapsed(meta);
    try {
      assert.equal(elapsed(), "4 sec");
      t.mock.timers.tick(1_000);
      assert.equal(elapsed(), "5 sec");

      step.setOptions({ ...options, status: "complete", durationSeconds: 5 });
      assert.equal(elapsed(), "");
      t.mock.timers.tick(1_000);
      assert.equal(elapsed(), "");

      step.setOptions(options);
      assert.equal(elapsed(), "6 sec");
    } finally {
      stop();
      assert.equal(elapsed(), "");
      step.destroy();
      t.mock.timers.setTime(10_000);
    }
  }
});

test("a running step's trigger describes its elapsed time every 15 seconds, not every second", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 10_000 });
  const startedAt = "1970-01-01T00:00:06Z";
  for (const primitive of [stepPrimitive, toolPrimitive, subagentPrimitive]) {
    const options = { status: "running", startedAt };
    const step = primitive(options);
    const description = () =>
      primitive.slots.trigger.attrs(step.get(), step.part("trigger"))["aria-description"];
    const meta = { setAttribute() {}, removeAttribute() {} };
    const stop = step.api.bindElapsed(meta);
    const changes = [];
    const unsubscribe = step.subscribe(() => changes.push(step.get().elapsed));
    try {
      assert.equal(description(), undefined);
      t.mock.timers.tick(10_000);
      assert.equal(description(), undefined);
      t.mock.timers.tick(1_000);
      assert.equal(description(), "15 sec elapsed");
      assert.deepEqual(changes, ["15 sec"]);

      step.setOptions({ ...options, status: "complete", durationSeconds: 15 });
      assert.equal(description(), undefined);
    } finally {
      unsubscribe();
      stop();
      step.destroy();
      t.mock.timers.setTime(10_000);
    }
  }
});
