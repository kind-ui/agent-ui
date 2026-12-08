import assert from "node:assert/strict";
import { test } from "node:test";
import { createTurnSettings } from "@kind-ui/agent-ui/adapters/ai-sdk";

const user = { id: "u1", role: "user", parts: [{ type: "text", text: "Delete the branch" }] };
const asking = {
  id: "a1",
  role: "assistant",
  parts: [
    {
      type: "tool-delete_branch",
      toolCallId: "c1",
      state: "approval-requested",
      input: {},
      approval: { id: "p1" },
    },
  ],
};
const answered = { ...asking, parts: [{ ...asking.parts[0], state: "approval-responded" }] };

test("a change made while a turn waits on an approval reaches the next message, not the turn's continuation", () => {
  const settings = createTurnSettings({ model: "gpt-6.2-sol", mode: "ask" });
  assert.deepEqual(settings.forRequest("chat-1", [user]), { model: "gpt-6.2-sol", mode: "ask" });
  const waiting = { id: "chat-1", status: "ready", messages: [user, asking] };
  assert.equal(settings.pending(waiting), false);

  settings.set({ model: "gpt-6.2-sol", mode: "full" });
  assert.equal(settings.pending(waiting), true, "a note says it applies to the next message");
  assert.deepEqual(settings.forRequest("chat-1", [user, answered]), { model: "gpt-6.2-sol", mode: "ask" });
  assert.equal(
    settings.pending({ ...waiting, status: "ready", messages: [user, { ...answered, parts: [] }] }),
    false,
  );

  const next = { id: "u2", role: "user", parts: [{ type: "text", text: "Now push it" }] };
  assert.deepEqual(settings.forRequest("chat-1", [user, answered, next]), {
    model: "gpt-6.2-sol",
    mode: "full",
  });
});

test("each chat keeps its own turn's settings, and an equal choice changes nothing", () => {
  const settings = createTurnSettings({ effort: "low" });
  let heard = 0;
  settings.subscribe(() => heard++);
  settings.forRequest("a", [user]);
  settings.set({ effort: "high" });
  settings.set({ effort: "high" });
  assert.equal(heard, 1);
  assert.deepEqual(settings.forRequest("b", [user]), { effort: "high" });
  assert.deepEqual(settings.forRequest("a", [user, answered]), { effort: "low" });
  assert.equal(settings.pending({ id: "a", status: "streaming", messages: [user, answered] }), true);
  assert.equal(settings.pending({ id: "b", status: "streaming", messages: [user] }), false);
});
