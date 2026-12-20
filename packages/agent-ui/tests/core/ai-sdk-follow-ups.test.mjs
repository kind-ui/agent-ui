import assert from "node:assert/strict";
import { test } from "node:test";
import { followUpsOf } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";

const answer = (parts) => ({ id: "a1", role: "assistant", status: "complete", parts });
const data = (name, value) => ({ type: "data", id: name, name, data: value });

test("follow-ups come from the newest data part with the name that holds a list, or from the function", () => {
  const message = answer([
    data("follow-ups", ["Old"]),
    data("follow-ups", ["Why?", { label: "Show me", prompt: "example" }]),
    data("forecast", { city: "Lisbon" }),
  ]);
  assert.deepEqual(followUpsOf(message, "follow-ups"), ["Why?", { label: "Show me", prompt: "example" }]);
  assert.equal(followUpsOf(message, "forecast"), undefined);
  assert.equal(followUpsOf(answer([]), "follow-ups"), undefined);
  assert.deepEqual(
    followUpsOf(message, (each) => [each.id]),
    ["a1"],
  );
});
