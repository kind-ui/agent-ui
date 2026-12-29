import assert from "node:assert/strict";
import { test } from "node:test";
import { queuePrimitive } from "@kind-ui/agent-ui/core";

test("Send now skips blocked items without blocking the rest of the queue", () => {
  const sent = [];
  const blocked = { id: "blocked", title: "Blocked", status: "pending", sendDisabled: true };
  const onSend = (id) => sent.push(id);
  const queue = queuePrimitive({ items: [blocked], onSend });
  assert.equal(queue.api.send, undefined);

  queue.setOptions({ items: [blocked, { id: "ready", title: "Ready", status: "pending" }], onSend });
  assert.equal(queue.api.send("blocked"), false);
  assert.equal(queue.api.send("ready"), true);
  assert.deepEqual(sent, ["ready"]);
});
