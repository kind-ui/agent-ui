import assert from "node:assert/strict";
import { test } from "node:test";
import { agent, PROTOCOL_VERSION, RequestError } from "@agentclientprotocol/sdk/unstable";
import { createChatView } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { createChatBranches } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
import { createAcpChat } from "@kind-ui/agent-ui/experimental/acp/chat";

test("authentication is explicit and does not replay a rejected prompt", async (t) => {
  const toClient = new TransformStream();
  const toAgent = new TransformStream();
  let signedIn = false;
  let prompts = 0;
  const remote = agent()
    .onRequest("initialize", () => ({
      protocolVersion: PROTOCOL_VERSION,
      authMethods: [{ id: "sign-in", name: "Sign in" }],
    }))
    .onRequest("authenticate", ({ params }) => {
      assert.equal(params.methodId, "sign-in");
      signedIn = true;
      return {};
    })
    .onRequest("session/new", () => ({ sessionId: "main" }))
    .onRequest("session/prompt", () => {
      prompts++;
      if (!signedIn) throw new RequestError(-32000, "Authentication required");
      return { stopReason: "end_turn" };
    })
    .connect({ readable: toAgent.readable, writable: toClient.writable });
  const chat = createAcpChat(
    { readable: toClient.readable, writable: toAgent.writable },
    { cwd: "/workspace" },
  );
  t.after(() => {
    chat.close();
    remote.close();
  });
  await assert.rejects(chat.sendMessage({ text: "Hello" }), /Authentication required/);
  assert.equal(chat.authRequired, true);
  assert.deepEqual(chat.authMethods, [{ id: "sign-in", name: "Sign in" }]);
  assert.deepEqual(chat.messages, []);
  await assert.rejects(chat.authenticate("unlisted"), /not offered/);
  assert.equal(signedIn, false);
  await chat.authenticate("sign-in");
  assert.equal(chat.authRequired, false);
  assert.equal(chat.status, "ready");
  assert.equal(prompts, 1);
  await chat.sendMessage({ text: "Hello" });
  assert.equal(prompts, 2);
  assert.equal(chat.messages.length, 2);
});

test("editing the first prompt without a fork point opens a new session", async (t) => {
  const toClient = new TransformStream();
  const toAgent = new TransformStream();
  let opened = 0;
  const prompts = [];
  const remote = agent()
    .onRequest("initialize", () => ({ protocolVersion: PROTOCOL_VERSION }))
    .onRequest("session/new", () => ({ sessionId: `session-${++opened}` }))
    .onRequest("session/prompt", ({ params }) => {
      prompts.push([params.sessionId, params.prompt[0].text]);
      return { stopReason: "end_turn" };
    })
    .connect({ readable: toAgent.readable, writable: toClient.writable });
  const chat = createAcpChat(
    { readable: toClient.readable, writable: toAgent.writable },
    { cwd: "/workspace" },
  );
  t.after(() => {
    chat.close();
    remote.close();
  });
  await chat.sendMessage({ text: "First" });
  await chat.sendMessage({ text: "Second" });
  const original = chat.messages;
  const [first, firstAnswer, second] = original;
  await assert.rejects(chat.sendMessage({ text: "Second, edited", messageId: second.id }), /fork point/);
  await chat.sendMessage({ text: "First, edited", messageId: first.id });
  assert.equal(chat.messages.length, 2);
  assert.equal(chat.messages[0].id, first.id);
  const edited = chat.messages;
  assert.throws(() => chat.setMessages([first, firstAnswer]), /session head/);
  chat.setMessages(original);
  await chat.sendMessage({ text: "Third" });
  chat.setMessages(edited);
  await chat.sendMessage({ text: "Continue edited" });
  assert.deepEqual(prompts, [
    ["session-1", "First"],
    ["session-1", "Second"],
    ["session-2", "First, edited"],
    ["session-1", "Third"],
    ["session-2", "Continue edited"],
  ]);
});

test("stopping during session setup does not send a prompt", async (t) => {
  const toClient = new TransformStream();
  const toAgent = new TransformStream();
  const opening = Promise.withResolvers();
  const opened = Promise.withResolvers();
  let prompts = 0;
  const remote = agent()
    .onRequest("initialize", () => ({ protocolVersion: PROTOCOL_VERSION }))
    .onRequest("session/new", () => {
      opening.resolve();
      return opened.promise;
    })
    .onRequest("session/prompt", () => {
      prompts++;
      return { stopReason: "end_turn" };
    })
    .connect({ readable: toAgent.readable, writable: toClient.writable });
  const chat = createAcpChat(
    { readable: toClient.readable, writable: toAgent.writable },
    { cwd: "/workspace" },
  );
  t.after(() => {
    chat.close();
    remote.close();
  });
  const sending = chat.sendMessage({ text: "Cancel before sending" });
  await opening.promise;
  const stopping = chat.stop();
  opened.resolve({ sessionId: "main" });
  await Promise.all([sending, stopping]);
  assert.equal(prompts, 0);
  assert.deepEqual(chat.messages, []);
  assert.equal(chat.status, "ready");
});

test("editing forks at the echoed prompt and switching branches continues the selected session", async (t) => {
  const prompts = [];
  const forks = [];
  const toClient = new TransformStream();
  const toAgent = new TransformStream();
  const remote = agent()
    .onRequest("initialize", () => ({
      protocolVersion: PROTOCOL_VERSION,
      agentCapabilities: { sessionCapabilities: { fork: {} } },
    }))
    .onRequest("session/new", () => ({ sessionId: "main" }))
    .onRequest("session/fork", ({ params }) => {
      forks.push([params.sessionId, params.cursorId]);
      return { sessionId: `fork-${forks.length}` };
    })
    .onRequest("session/prompt", async ({ client, params: { sessionId, prompt } }) => {
      prompts.push([sessionId, prompt[0].text]);
      const messageId = `user-${prompts.length}`;
      const update = (update) => client.notify("session/update", { sessionId, update });
      await update({
        sessionUpdate: "cursor_update",
        cursorId: "unrelated",
        anchor: { type: "user_message", messageId: "other", position: "before" },
        capabilities: { fork: {} },
      });
      await update({ sessionUpdate: "user_message_chunk", messageId, content: prompt[0] });
      if (prompt[0].text !== "Continue original") {
        await update({
          sessionUpdate: "cursor_update",
          cursorId: messageId,
          anchor: { type: "user_message", messageId, position: "before" },
          capabilities: { fork: {} },
        });
      }
      const answerId = `assistant-${prompts.length}`;
      await update({
        sessionUpdate: "agent_message_chunk",
        messageId: answerId,
        content: { type: "text", text: "Done" },
      });
      await update({
        sessionUpdate: "cursor_update",
        cursorId: answerId,
        anchor: { type: "agent_message", messageId: answerId, position: "after" },
        capabilities: { fork: {} },
      });
      return { stopReason: "end_turn" };
    })
    .connect({ readable: toAgent.readable, writable: toClient.writable });
  const chat = createAcpChat(
    { readable: toClient.readable, writable: toAgent.writable },
    { cwd: "/workspace" },
  );
  t.after(() => {
    chat.close();
    remote.close();
  });
  const view = createChatView({ branches: createChatBranches() });
  await chat.sendMessage({ text: "Original" });
  const [user, answer] = chat.messages;
  view.read(chat);
  const actions = view.actions(chat);
  await actions.edit(user.id, "Edit");
  assert.equal(chat.messages[0].id, user.id);
  assert.deepEqual(forks, [["main", "user-1"]]);
  assert.equal(view.read(chat).messages[0].branch.count, 2);
  assert.equal(actions.switchBranch(user.id, 0), true);
  assert.equal(chat.messages[1], answer);
  await actions.regenerate(answer.id);
  assert.deepEqual(forks, [
    ["main", "user-1"],
    ["main", "user-1"],
  ]);
  assert.equal(view.read(chat).messages[1].branch.count, 2);
  await chat.regenerate();
  assert.deepEqual(forks.at(-1), ["fork-2", "user-3"]);
  view.read(chat);
  assert.equal(actions.switchBranch(chat.messages[1].id, 0), true);
  await chat.sendMessage({ text: "Continue original" });
  assert.deepEqual(prompts, [
    ["main", "Original"],
    ["fork-1", "Edit"],
    ["fork-2", "Original"],
    ["fork-3", "Original"],
    ["main", "Continue original"],
  ]);
  assert.throws(() => chat.setMessages([user, answer]), /not at the session head/);
  await actions.edit(chat.messages[2].id, "Revised continuation");
  assert.deepEqual(forks.at(-1), ["main", "assistant-1"]);
  assert.deepEqual(prompts.at(-1), ["fork-4", "Revised continuation"]);
});

test("ACP work and child permissions reach the shared chat view", async (t) => {
  let terminalText = "Starting";
  const cancelled = Promise.withResolvers();
  const finishCancellation = Promise.withResolvers();
  const app = agent()
    .onRequest("initialize", ({ params }) => {
      assert.equal(params.clientCapabilities.terminal, true);
      return { protocolVersion: PROTOCOL_VERSION };
    })
    .onRequest("session/new", () => ({ sessionId: "main" }))
    .onRequest("session/prompt", async ({ client, params: { sessionId, prompt } }) => {
      const update = (update) => client.notify("session/update", { sessionId, update });
      await update({
        sessionUpdate: "plan",
        entries: [{ content: "Update the note", priority: "medium", status: "in_progress" }],
      });
      if (prompt[0].text === "Update the note")
        await update({ sessionUpdate: "subagent_update", sessionId: "editor", title: "Editor" });
      const child = (update) => client.notify("session/update", { sessionId: "editor", update });
      const toolCall = { toolCallId: "edit", kind: "edit", title: "Update `note.txt`" };
      await child({ sessionUpdate: "tool_call", ...toolCall, status: "pending" });
      const decision = await client.request("session/request_permission", {
        sessionId: "editor",
        toolCall,
        options: [
          { kind: "allow_once", optionId: "yes", name: "Allow once" },
          { kind: "reject_once", optionId: "no", name: "Deny" },
        ],
      });
      if (prompt[0].text === "Cancel the edit") {
        assert.deepEqual(decision.outcome, { outcome: "cancelled" });
        cancelled.resolve();
        await finishCancellation.promise;
        return { stopReason: "cancelled" };
      }
      if (prompt[0].text === "Deny the edit") {
        assert.deepEqual(decision.outcome, { outcome: "selected", optionId: "no" });
        await child({ sessionUpdate: "tool_call_update", toolCallId: "edit", status: "failed" });
        return { stopReason: "end_turn" };
      }
      assert.deepEqual(decision.outcome, { outcome: "selected", optionId: "yes" });
      const { terminalId } = await client.request("terminal/create", {
        sessionId: "editor",
        command: "fixture-command",
      });
      await child({
        sessionUpdate: "tool_call_update",
        toolCallId: "edit",
        status: "in_progress",
        content: [{ type: "terminal", terminalId }],
      });
      terminalText = "Updated output";
      chat.terminalChanged(terminalId);
      await child({
        sessionUpdate: "tool_call_update",
        toolCallId: "edit",
        status: "completed",
        content: [
          { type: "terminal", terminalId },
          { type: "diff", path: "/workspace/note.txt", oldText: "old", newText: "new" },
        ],
      });
      await child({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Note changed" } });
      await update({ sessionUpdate: "subagent_update", sessionId: "editor", state: { state: "idle" } });
      await update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Updated" } });
      return { stopReason: "end_turn" };
    });
  const toClient = new TransformStream();
  const toAgent = new TransformStream();
  const remote = app.connect({ readable: toAgent.readable, writable: toClient.writable });
  const chat = createAcpChat(
    { readable: toClient.readable, writable: toAgent.writable },
    {
      cwd: "/workspace",
      terminal: {
        "terminal/create": () => ({ terminalId: "terminal" }),
        "terminal/output": () => ({ output: terminalText, truncated: false }),
        "terminal/release": () => ({}),
        "terminal/wait_for_exit": () => ({ exitCode: 0 }),
        "terminal/kill": () => ({}),
      },
      terminalOutput: () => ({ output: terminalText }),
    },
  );
  t.after(() => {
    chat.close();
    remote.close();
  });
  const view = createChatView();
  const approved = Promise.withResolvers();
  const off = chat.subscribe(() => {
    const step = view
      .read(chat)
      .messages.at(-1)
      ?.parts.find((part) => part.type === "step");
    if (step?.step.status !== "awaiting-input") return;
    off();
    approved.resolve(view.actions(chat).approve(step.step.call.approval));
  });
  await Promise.all([chat.sendMessage({ text: "Update the note" }), approved.promise]);
  const { parts } = view.read(chat).messages.at(-1);
  assert.deepEqual(
    parts.map((part) => (part.type === "data" ? part.name : part.type)),
    ["plan", "subagent", "step", "terminal", "text"],
  );
  assert.equal(parts[1].data.label, "Editor");
  assert.equal(parts[1].data.status, "complete");
  assert.equal(parts[1].data.result, "Note changed");
  assert.equal(parts[3].data.output, "Updated output");
  const call = parts[2].step.call;
  assert.equal(call.title, "Update `note.txt`");
  assert.equal(parts[2].step.status, "complete");
  assert.equal(call.approval?.state, "responded");
  assert.equal(call.approval?.decision?.approved, true);
  assert.deepEqual(call.output.value.files, [{ path: "/workspace/note.txt", before: "old", after: "new" }]);
  assert.equal(parts[4].text, "Updated");

  const nextPermission = () =>
    new Promise((resolve) => {
      const off = chat.subscribe(() => {
        const request = chat.messages.at(-1)?.parts.find((part) => part.state === "approval-requested");
        if (!request) return;
        off();
        resolve(request.approval.id);
      });
    });
  const denied = nextPermission();
  const denying = chat.sendMessage({ text: "Deny the edit" });
  chat.addToolApprovalResponse({ id: await denied, approved: false });
  await denying;
  assert.equal(
    chat.messages.at(-1).parts.find((part) => part.type === "dynamic-tool").state,
    "output-denied",
  );

  const pending = nextPermission();
  const prompt = chat.sendMessage({ text: "Cancel the edit" });
  const id = await pending;
  let stopSettled = false;
  const stopped = chat.stop().then(() => {
    stopSettled = true;
  });
  assert.throws(() => chat.addToolApprovalResponse({ id, approved: true }), /no longer pending/);
  await cancelled.promise;
  await new Promise(setImmediate);
  finishCancellation.resolve();
  assert.equal(stopSettled, false);
  await stopped;
  assert.equal(chat.status, "ready");
  await prompt;
  assert.ok(chat.messages.at(-1).parts.every((part) => part.state !== "approval-requested"));
});

function connect(t, prompt) {
  const toClient = new TransformStream();
  const toAgent = new TransformStream();
  const remote = agent()
    .onRequest("initialize", () => ({ protocolVersion: PROTOCOL_VERSION }))
    .onRequest("session/new", () => ({ sessionId: "main" }))
    .onRequest("session/prompt", async ({ client, params: { sessionId } }) => {
      await prompt(
        (update, session = sessionId) => client.notify("session/update", { sessionId: session, update }),
        client,
      );
      return { stopReason: "end_turn" };
    })
    .connect({ readable: toAgent.readable, writable: toClient.writable });
  const chat = createAcpChat(
    { readable: toClient.readable, writable: toAgent.writable },
    { cwd: "/workspace" },
  );
  t.after(() => {
    chat.close();
    remote.close();
  });
  return chat;
}

const dataParts = (chat) => chat.messages.at(-1).parts.filter((part) => part.type.startsWith("data-"));

test("plans are removed by id, unknown removals are ignored and markdown plans keep their text", async (t) => {
  const chat = connect(t, async (update) => {
    await update({
      sessionUpdate: "plan_update",
      plan: {
        type: "items",
        planId: "a",
        entries: [{ content: "Read", priority: "medium", status: "pending" }],
      },
    });
    await update({
      sessionUpdate: "plan_update",
      plan: { type: "markdown", planId: "b", content: "1. Write" },
    });
    await update({ sessionUpdate: "plan_removed", planId: "unknown" });
    await update({ sessionUpdate: "plan_removed", planId: "a" });
  });
  await chat.sendMessage({ text: "Plan" });
  assert.deepEqual(dataParts(chat), [
    { type: "data-plan", id: "plan:b", data: { items: [], markdown: "1. Write" } },
  ]);
});

test("a permission without a one-time approval is never answered with a lasting one", async (t) => {
  let outcome;
  const chat = connect(t, async (update, client) => {
    await update({ sessionUpdate: "tool_call", toolCallId: "run", title: "Run", status: "pending" });
    ({ outcome } = await client.request("session/request_permission", {
      sessionId: "main",
      toolCall: { toolCallId: "run" },
      options: [
        { kind: "allow_always", optionId: "always", name: "Always allow" },
        { kind: "reject_once", optionId: "no", name: "Deny" },
      ],
    }));
  });
  await chat.sendMessage({ text: "Run it" });
  assert.deepEqual(outcome, { outcome: "selected", optionId: "no" });
  const tool = chat.messages.at(-1).parts.find((part) => part.type === "dynamic-tool");
  assert.equal(tool.state, "output-error");
  assert.match(tool.errorText, /one-time/);
});

test("a later rejected permission does not reuse the same tool's earlier approval", async (t) => {
  let outcome;
  const chat = connect(t, async (update, client) => {
    await update({ sessionUpdate: "tool_call", toolCallId: "run", title: "Run", status: "pending" });
    const permission = { sessionId: "main", toolCall: { toolCallId: "run" } };
    await client.request("session/request_permission", {
      ...permission,
      options: [{ kind: "allow_once", optionId: "yes", name: "Allow" }],
    });
    ({ outcome } = await client.request("session/request_permission", {
      ...permission,
      options: [{ kind: "reject_once", optionId: "no", name: "Deny" }],
    }));
    await update({ sessionUpdate: "tool_call_update", toolCallId: "run", status: "failed" });
  });
  const off = chat.subscribe(() => {
    const tool = chat.messages.at(-1)?.parts.find((part) => part.state === "approval-requested");
    if (!tool) return;
    off();
    chat.addToolApprovalResponse({ id: tool.approval.id, approved: true });
  });
  await chat.sendMessage({ text: "Run it" });
  assert.deepEqual(outcome, { outcome: "selected", optionId: "no" });
  const tool = chat.messages.at(-1).parts.find((part) => part.type === "dynamic-tool");
  assert.equal(tool.state, "output-error");
  assert.equal(tool.approval, undefined);
});

test("Deny falls back to reject always when the agent offers no reject once", async (t) => {
  let outcome;
  const chat = connect(t, async (update, client) => {
    await update({ sessionUpdate: "tool_call", toolCallId: "run", title: "Run", status: "pending" });
    ({ outcome } = await client.request("session/request_permission", {
      sessionId: "main",
      toolCall: { toolCallId: "run" },
      options: [
        { kind: "allow_once", optionId: "yes", name: "Allow" },
        { kind: "reject_always", optionId: "never", name: "Never" },
      ],
    }));
  });
  const off = chat.subscribe(() => {
    const tool = chat.messages.at(-1)?.parts.find((part) => part.type === "dynamic-tool");
    if (tool?.state !== "approval-requested") return;
    off();
    chat.addToolApprovalResponse({ id: tool.approval.id, approved: false });
  });
  await chat.sendMessage({ text: "Run it" });
  assert.deepEqual(outcome, { outcome: "selected", optionId: "never" });
});

test("messages between the session and a subagent show as its task and result", async (t) => {
  const chat = connect(t, async (update) => {
    await update({ sessionUpdate: "subagent_update", sessionId: "editor", title: "Editor" });
    await update({ sessionUpdate: "session_message", messageId: "m1", recipientSessionId: "editor" });
    await update({
      sessionUpdate: "session_message_chunk",
      messageId: "m1",
      content: { type: "text", text: "Fix " },
    });
    await update({
      sessionUpdate: "session_message_chunk",
      messageId: "m1",
      content: { type: "text", text: "it" },
    });
    await update({
      sessionUpdate: "session_message",
      messageId: "m2",
      senderSessionId: "editor",
      content: [{ type: "text", text: "Fixed" }],
    });
  });
  await chat.sendMessage({ text: "Delegate" });
  const [subagent] = dataParts(chat);
  assert.equal(subagent.data.task, "Fix it");
  assert.equal(subagent.data.result, "Fixed");
});
