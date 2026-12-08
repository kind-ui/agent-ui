import assert from "node:assert/strict";
import { mock, test } from "node:test";
import {
  createApprovalRules,
  createChatView,
  toolApprovalWithRules,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { alwaysAllowable, createMockAgent, FixtureChat, policy } from "../fixtures/shared/ai-sdk.ts";

const START = Date.parse("2026-12-03T09:00:00Z");

function setup({ rules = {}, tools = { search_docs: { always: true } }, sent } = {}) {
  let clock = START;
  const approvals = createApprovalRules({ now: () => clock, ...rules });
  const agent = createMockAgent({ body: () => ({ approvalRules: (sent ?? approvals).rules() }) });
  const view = createChatView({ tools, approvals });
  const reads = [];
  const responses = [];
  const chat = new FixtureChat({
    id: "chat-1",
    transport: agent.transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onWrite: () => reads.push(view.read(chat)),
  });
  const respond = chat.addToolApprovalResponse;
  chat.addToolApprovalResponse = (response) => {
    responses.push(response);
    return respond(response);
  };
  return {
    agent,
    approvals,
    view,
    chat,
    reads,
    responses,
    actions: view.actions(chat),
    now: () => view.read(chat),
    advance: (ms) => {
      clock += ms;
    },
  };
}

const tool = (state) => {
  const parts = state.messages.at(-1).parts.filter((part) => part.type === "step");
  return parts.at(-1).step;
};

const settled = (chat, now) => () =>
  chat.status === "ready" && now().messages.at(-1).parts.at(-1).type === "text";

test("approval: a request asks with the policy's reason", async () => {
  const { actions, now } = setup();
  await actions.submit({ text: "approval" });
  const { call, status } = tool(now());
  assert.equal(status, "awaiting-input");
  assert.equal(call.approval.state, "requested");
  assert.equal(call.approval.requestReason, "Deletes a branch on the remote");
  assert.equal(call.approval.decision, undefined);
  assert.equal(tool(now()).alwaysScope, undefined);
});

test("approval: automatic approvals and denials map to auto", async () => {
  const approved = setup();
  await approved.actions.submit({ text: "auto-approval" });
  const ran = tool(approved.now()).call.approval;
  assert.equal(ran.state, "auto");
  assert.deepEqual(ran.decision, { approved: true });

  const denied = setup();
  await denied.actions.submit({ text: "denial" });
  const refused = tool(denied.now()).call.approval;
  assert.equal(refused.state, "auto");
  assert.deepEqual(refused.decision, { approved: false, reason: "Tables are never dropped" });
});

test("approval: approve's promise holds Confirmation's Sending lock until the chat has the answer", async () => {
  const { actions, chat, now } = setup();
  await actions.submit({ text: "approval" });
  const { approval } = tool(now()).call;
  let answered = false;
  const answering = actions.approve(approval).then(() => {
    answered = true;
  });
  assert.equal(answered, false);
  await answering;
  assert.equal(chat.messages.at(-1).parts.at(-1).state !== "approval-requested", true);
  await waitFor(settled(chat, now));
  const decided = tool(now()).call.approval;
  assert.equal(decided.state, "responded");
  assert.deepEqual(decided.decision, { approved: true });
});

test("approval: a denial keeps its reason, and one without a reason has none", async () => {
  const reasoned = setup();
  await reasoned.actions.submit({ text: "approval" });
  await reasoned.actions.deny(tool(reasoned.now()).call.approval, { reason: "Not today" });
  await waitFor(settled(reasoned.chat, reasoned.now));
  const withReason = tool(reasoned.now()).call;
  assert.equal(withReason.approval.state, "responded");
  assert.equal(withReason.outcome, "denied");
  assert.deepEqual(withReason.approval.decision, { approved: false, reason: "Not today" });

  const plain = setup();
  await plain.actions.submit({ text: "approval" });
  await plain.actions.deny(tool(plain.now()).call.approval);
  await waitFor(settled(plain.chat, plain.now));
  assert.deepEqual(tool(plain.now()).call.approval.decision, { approved: false });
});

test("approval: past its deadline, onExpire deny sends exactly one Expired denial", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const deadline = new Date(START + 60_000).toISOString();
    const { actions, chat, now, responses, advance, agent } = setup({ rules: { expiresAt: () => deadline } });
    await actions.submit({ text: "approval" });
    const asked = tool(now()).call.approval;
    assert.equal(asked.expiresAt, deadline);
    assert.equal(asked.state, "requested");
    advance(60_000);
    mock.timers.tick(60_000);
    now();
    now();
    await waitFor(settled(chat, now));
    assert.deepEqual(responses, [{ id: asked.approvalId, approved: false, reason: "Expired" }]);
    const { call } = tool(now());
    assert.equal(call.approval.state, "expired");
    assert.equal(call.outcome, "cancelled");
    assert.deepEqual(call.approval.decision, { approved: false, reason: "Expired" });
    // The denial continues the turn the agent was waiting on.
    assert.equal(agent.model.doStreamCalls.length, 2);
    assert.equal(now().messages.at(-1).parts.at(-1).text, "Merged branches are cleaned up. ");
  } finally {
    mock.timers.reset();
  }
});

test("approval: past its deadline, onExpire keep shows Expired and sends nothing", async () => {
  const deadline = new Date(START + 60_000).toISOString();
  const { actions, now, responses, advance } = setup({
    rules: { expiresAt: () => deadline, onExpire: "keep" },
  });
  await actions.submit({ text: "approval" });
  advance(60_001);
  assert.equal(tool(now()).call.approval.state, "expired");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(responses, []);
});

test("approval: Always allow records a rule, approves, and the next call is approved by the server", async () => {
  const { actions, approvals, chat, now } = setup();
  await actions.submit({ text: "always" });
  const first = tool(now()).call.approval;
  assert.equal(first.state, "requested");
  assert.equal(tool(now()).alwaysScope, "in this chat");
  await actions.alwaysAllow(first, { always: true, scope: "in this chat" });
  await waitFor(settled(chat, now));
  assert.deepEqual(approvals.rules(), [{ tool: "search_docs", scope: "chat", chatId: "chat-1" }]);
  const always = {
    approved: true,
    reason: "Always allowed in this chat",
    always: true,
    scope: "in this chat",
  };
  assert.deepEqual(tool(now()).call.approval.decision, always);

  await actions.submit({ text: "always" });
  await waitFor(settled(chat, now));
  const second = tool(now()).call.approval;
  assert.equal(second.state, "auto");
  assert.deepEqual(second.decision, always);

  // After a reload with new storage, the words come from the parts alone.
  const reloaded = createChatView({ approvals: createApprovalRules() }).read(chat);
  const decisions = reloaded.messages
    .flatMap((message) => message.parts)
    .filter((part) => part.type === "step")
    .map((part) => part.step.call.approval.decision);
  assert.deepEqual(decisions, [always, always]);
});

test("approval: a rule's expiresAt drops it, and revoke removes it", () => {
  let clock = START;
  const approvals = createApprovalRules({ now: () => clock, ruleLifetime: 60_000 });
  const rule = approvals.allow("search_docs", "chat-1", "a1");
  assert.equal(rule.expiresAt, new Date(START + 60_000).toISOString());
  clock += 60_000;
  assert.deepEqual(approvals.rules(), []);

  approvals.allow("search_docs", "chat-1", "a2");
  approvals.revoke("search_docs");
  assert.deepEqual(approvals.rules(), []);
});

test("approval: rules round-trip through storage", () => {
  const items = new Map();
  const storage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
  };
  createApprovalRules({ storage, scope: "session" }).allow("search_docs", "chat-1", "a1");
  const again = createApprovalRules({ storage, scope: "session" });
  assert.deepEqual(again.rules(), [{ tool: "search_docs", scope: "session" }]);
  assert.deepEqual(JSON.parse(items.get("kind-approval-rules")), {
    rules: [{ tool: "search_docs", scope: "session" }],
  });
  assert.equal(again.scopeText(), "in this session");
});

const decide = (config, toolName, input = {}) =>
  typeof config === "function"
    ? config({
        toolCall: { toolName, input },
        tools: undefined,
        toolsContext: {},
        runtimeContext: {},
        messages: [],
      })
    : typeof config[toolName] === "function"
      ? config[toolName](input, {})
      : config[toolName];

test("approval: toolApprovalWithRules approves only what the server offers and would ask about", async () => {
  const forged = [
    { tool: "search_docs", scope: "chat", chatId: "chat-1" },
    { tool: "delete_branch", scope: "session" },
    { tool: "drop_table", scope: "session" },
  ];
  const wrapped = toolApprovalWithRules(forged, policy, { alwaysAllowable, chatId: "chat-1" });
  assert.deepEqual(decide(wrapped, "search_docs"), {
    type: "approved",
    reason: "Always allowed in this chat",
  });
  assert.deepEqual(decide(wrapped, "delete_branch"), policy.delete_branch);
  assert.deepEqual(decide(wrapped, "drop_table"), policy.drop_table);

  const elsewhere = toolApprovalWithRules(forged, policy, { alwaysAllowable, chatId: "chat-2" });
  assert.equal(decide(elsewhere, "search_docs"), "user-approval");

  const expired = [{ tool: "search_docs", scope: "session", expiresAt: new Date(START).toISOString() }];
  const late = toolApprovalWithRules(expired, policy, { alwaysAllowable, chatId: "c", now: () => START });
  assert.equal(decide(late, "search_docs"), "user-approval");

  assert.equal(
    decide(toolApprovalWithRules("junk", policy, { alwaysAllowable, chatId: "c" }), "search_docs"),
    "user-approval",
  );
});

test("approval: toolApprovalWithRules never turns denied into approved, in either policy form", async () => {
  const rules = [{ tool: "search_docs", scope: "session" }];
  const options = { alwaysAllowable: ["search_docs"], chatId: "c" };
  const generic = toolApprovalWithRules(rules, () => ({ type: "denied", reason: "Off" }), options);
  assert.deepEqual(await decide(generic, "search_docs"), { type: "denied", reason: "Off" });
  const asks = toolApprovalWithRules(rules, async () => "user-approval", options);
  assert.deepEqual(await decide(asks, "search_docs"), {
    type: "approved",
    reason: "Always allowed in this session",
  });
  const perTool = toolApprovalWithRules(rules, { search_docs: () => "denied" }, options);
  assert.equal(await decide(perTool, "search_docs"), "denied");
});

test("approval: a forged rule for a tool the server never offered still asks a person", async () => {
  const forged = createApprovalRules();
  forged.allow("delete_branch", "chat-1", "x");
  const { now, actions } = setup({ sent: forged });
  await actions.submit({ text: "approval" });
  assert.equal(tool(now()).call.approval.state, "requested");
});

async function waitFor(check) {
  for (let turn = 0; turn < 1000 && !check(); turn++) await new Promise((resolve) => setImmediate(resolve));
  assert.ok(check(), "condition never held");
}
