import assert from "node:assert/strict";
import { test } from "node:test";
import {
  avatarInitials,
  subagentMeta,
  subagentPanelDetails,
  subagentPanelPrimitive,
  subagentPreviewPrimitive,
  subagentPrimitive,
  subagentStatus,
} from "@kind-ui/agent-ui/core";
import { checkServer } from "@ui-sdk/core/testing";

test("avatarInitials", () => {
  assert.equal(avatarInitials("Code reviewer"), "CR");
  assert.equal(avatarInitials("ada"), "A");
  assert.equal(avatarInitials("  "), "?");
  assert.equal(avatarInitials(" test   writer bot "), "TW");
  assert.equal(avatarInitials("ünïcode 𝒳ray"), "Ü𝒳");
  assert.equal(avatarInitials("ßtraße bot"), "ßB");
  assert.equal(avatarInitials("e\u0301lodie dupont"), "E\u0301D");
  assert.equal(avatarInitials("👩‍💻 coder"), "C");
  assert.equal(avatarInitials("(beta) reviewer"), "BR");
});

test("the status in words, with the duration once complete", () => {
  assert.equal(subagentStatus("running", 4), "Working");
  assert.equal(subagentStatus("complete"), "Done");
  assert.equal(subagentStatus("complete", 11.6), "Done in 12 s");
  assert.equal(subagentStatus("cancelled", 3), "Stopped");
  assert.equal(subagentStatus("bogus"), "Waiting");
});

test("the panel's initial window is bounded and its rows retain their list positions", () => {
  const items = Array.from({ length: 500 }, (_, index) => ({
    id: `agent-${index}`,
    title: `Agent ${index}`,
    status: "complete",
  }));
  const instance = subagentPanelPrimitive({ items });
  assert.deepEqual(
    instance.get().rows.map(({ key }) => key),
    items.slice(0, 8).map(({ id }) => id),
  );
  instance.destroy();
  const html = checkServer(
    subagentPanelPrimitive,
    { items },
    '<root><viewport><list><row value="agent-7"></row></list></viewport></root>',
  );
  assert.match(html, /aria-setsize="500"/);
  assert.match(html, /aria-posinset="8"/);
});

test("the detail card uses the result when available and otherwise shows the latest progress", () => {
  const item = {
    id: "review",
    title: "Review retry logic",
    status: "running",
    model: "GPT-5",
    effort: "High",
    workspace: "review/retry",
    progress: "Checking cancellation",
  };
  assert.deepEqual(subagentPanelDetails(item), {
    status: "Working",
    model: "GPT-5 · High",
    workspace: "review/retry",
    metadata: "Working · GPT-5 · High · review/retry",
    summary: "Checking cancellation",
  });

  assert.equal(
    subagentPanelDetails({ ...item, status: "complete", result: "No issues found" }).summary,
    "No issues found",
  );
});

test("preview metadata omits separators for missing fields", () => {
  const item = { id: "review", title: "Review retry logic", status: "complete", durationSeconds: 42 };
  assert.equal(subagentPanelDetails(item).metadata, "Done in 42 s");
  assert.equal(
    subagentPanelDetails({ ...item, workspace: "total.test.ts" }).metadata,
    "Done in 42 s · total.test.ts",
  );
});

test("the detail dialog is named from its subagent title, without the trigger's status", () => {
  const html = checkServer(
    subagentPreviewPrimitive,
    { item: { id: "review", title: "Review retry logic", status: "running" } },
    "<root><trigger>Review retry logic Working</trigger><content keepMounted>Checking cancellation</content></root>",
  );
  assert.match(html, /role="dialog"[^>]*aria-label="Review retry logic"/);
  assert.doesNotMatch(html, /role="dialog"[^>]*aria-labelledby=/);
});

test("the meta says what needs attention before the status, then the model", () => {
  assert.equal(subagentMeta({ status: "running", attention: "", model: "GPT-5" }), "Working · GPT-5");
  assert.equal(
    subagentMeta({ status: "running", attention: "Waiting for approval", model: "" }),
    "Waiting for approval",
  );
});

test("an avatar element shows the avatar part without an avatarSrc", () => {
  const { slots } = subagentPrimitive;
  const avatar = { kind: "node" };
  const subagent = subagentPrimitive({ agentName: "Explorer", avatar });
  const state = subagent.get();
  assert.equal(slots.avatar.present(state, subagent.part("avatar")), true);
  assert.equal(slots.avatar.state(state, subagent.part("avatar")).avatar, avatar);
  subagent.setOptions({ agentName: "Explorer" });
  assert.equal(slots.avatar.present(subagent.get(), subagent.part("avatar")), false);
});
