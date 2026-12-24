import assert from "node:assert/strict";
import { test } from "node:test";
import { stepPrimitive, subagentPrimitive, toolPrimitive } from "@kind-ui/agent-ui/core";

test("running steps tick from the host timestamp only while mounted", (t) => {
  t.mock.timers.enable({ apis: ["Date", "setInterval"], now: 10_000 });
  const startedAt = "1970-01-01T00:00:06Z";
  for (const primitive of [stepPrimitive, toolPrimitive, subagentPrimitive]) {
    const options = { status: "running", startedAt };
    const step = primitive(options);
    assert.equal(step.get().elapsed, "");
    const stop = step.api.bindElapsed();
    try {
      assert.equal(step.get().elapsed, "4 sec");
      t.mock.timers.tick(1_000);
      assert.equal(step.get().elapsed, "5 sec");

      step.setOptions({ ...options, status: "complete", durationSeconds: 5 });
      assert.equal(step.get().elapsed, "");
      t.mock.timers.tick(1_000);
      assert.equal(step.get().elapsed, "");

      step.setOptions(options);
      assert.equal(step.get().elapsed, "6 sec");
    } finally {
      stop();
      step.destroy();
      t.mock.timers.setTime(10_000);
    }
  }
});
