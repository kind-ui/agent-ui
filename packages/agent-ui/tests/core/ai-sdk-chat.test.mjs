import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createApprovalRules,
  createChatView,
  diffTool,
  fileSearchTool,
  terminalTool,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import {
  chatTurnPreview,
  createMinimapTurnStart,
  toolDisplay,
  toolRendererProps,
} from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
import { createMarkdownEngine } from "@kind-ui/agent-ui/core";
import {
  lastAssistantMessageIsCompleteWithApprovalResponses,
  lastAssistantMessageIsCompleteWithToolCalls,
} from "ai";
import { createMockAgent, FixtureChat, SIGN_IN_PATCH } from "../fixtures/shared/ai-sdk.ts";

// What Terminal and Diff get for a step, as a layer draws them.
const terminalProps = (renderer, step, error) => toolDisplay(renderer, { ...step, error }, {}).terminal;
const diffFiles = (renderer, step) => toolDisplay(renderer, step, {}).files;

test("turn previews preserve text after leading whitespace and clip at a code point boundary", () => {
  const title = `${"a".repeat(99)}🙂`;
  assert.deepEqual(
    chatTurnPreview(
      [
        { role: "user", parts: [{ type: "text", text: `${" ".repeat(120)}${title}b` }] },
        { role: "assistant", parts: [{ type: "text", text: `${" ".repeat(250)}First\nreply` }] },
      ],
      0,
    ),
    { title: `${title}…`, excerpt: "First reply" },
  );
});

test("a turn preview carries when its message was sent", () => {
  const messages = [
    { role: "user", createdAt: "2026-11-14T22:14:00.000Z", parts: [{ type: "text", text: "Fix the build" }] },
    { role: "assistant", parts: [{ type: "text", text: "Done" }] },
    {
      role: "user",
      metadata: { createdAt: Date.UTC(2026, 10, 15, 9) },
      parts: [{ type: "text", text: "Ship it" }],
    },
  ];
  assert.deepEqual(chatTurnPreview(messages, 0), {
    title: "Fix the build",
    excerpt: "Done",
    time: "2026-11-14T22:14:00.000Z",
  });
  assert.deepEqual(chatTurnPreview(messages, 2), { title: "Ship it", time: "2026-11-15T09:00:00.000Z" });
});

test("turn marks keep their classifier across reply updates and remap same-length histories", () => {
  const turnsOf = createMinimapTurnStart();
  const prompt = { role: "user" };
  const answer = { role: "assistant" };
  const first = turnsOf([prompt, answer]);
  assert.equal(first(0), true);
  assert.equal(turnsOf([prompt, { ...answer }]), first);
  const shifted = turnsOf([answer, prompt]);
  assert.equal(shifted(0), false);
  assert.equal(shifted(1), true);
});

test("fileSearchTool groups paths and keeps snippets literal without mutating the result", () => {
  const result = [
    { path: "src/a.ts", line: 7, preview: "**literal**" },
    { path: "src/b.ts" },
    { path: "src/a.ts", line: 21, preview: "```\n[not a link](https://example.com)" },
  ];
  const renderer = fileSearchTool({ results: (output) => output });
  const step = {
    status: "complete",
    call: { input: { state: "ready", value: {} }, output: { state: "available", value: result } },
  };
  const shown = toolDisplay(renderer, step, {});
  const rendered = shown.call.output.value;
  const { set } = createMarkdownEngine();
  assert.deepEqual(
    set(rendered, false).flatMap(({ node }) => node.children.map(({ type, value }) => [type, value])),
    [
      ["code", "src/a.ts\n7: **literal**\n21: ```\n[not a link](https://example.com)"],
      ["code", "src/b.ts"],
    ],
  );
  assert.equal(step.call.output.value, result);
  assert.equal(
    toolDisplay(renderer, { ...step, call: { ...step.call, output: undefined } }, {}).call,
    undefined,
  );
});

function setup({ snapshot = "clone", tools, automatic = false, messages } = {}) {
  const agent = createMockAgent();
  const view = createChatView({ tools });
  const reads = [];
  const chat = new FixtureChat({
    transport: agent.transport,
    snapshot,
    messages,
    sendAutomaticallyWhen:
      automatic === true ? lastAssistantMessageIsCompleteWithApprovalResponses : automatic || undefined,
    onWrite: () => reads.push(view.read(chat)),
  });
  const calls = { sendMessage: [], regenerate: [] };
  for (const name of Object.keys(calls)) {
    const original = chat[name];
    chat[name] = (...args) => {
      calls[name].push(args);
      return original(...args);
    };
  }
  return { agent, view, chat, reads, calls, actions: view.actions(chat), now: () => view.read(chat) };
}

const last = (state) => state.messages.at(-1);
const steps = (message) => message.parts.filter((part) => part.type === "step").map((part) => part.step);

test("chat view: submitted, then streaming, then complete", async () => {
  const { actions, reads, now } = setup();
  await actions.submit({ text: "text", attachments: [] });
  const submitted = reads.find((state) => state.status === "submitted");
  assert.equal(submitted.running, true);
  assert.equal(last(submitted).role, "user");
  assert.equal(last(submitted).status, "submitted");
  const streaming = reads.find((state) => state.status === "streaming" && last(state).role === "assistant");
  assert.equal(last(streaming).status, "streaming");
  assert.equal(streaming.messages[0].status, "complete");
  assert.equal(last(streaming).parts[0].state, "streaming");
  const done = now();
  assert.equal(done.running, false);
  assert.equal(last(done).status, "complete");
  assert.equal(last(done).parts[0].text, "Here is a short answer in a few words. ");
});

test("chat view: reasoning runs, then settles", async () => {
  const { actions, reads, now } = setup();
  await actions.submit({ text: "reasoning" });
  assert.ok(
    reads.some((state) => last(state).parts.some((p) => p.type === "reasoning" && p.state === "streaming")),
  );
  const [reasoning, text] = last(now()).parts;
  assert.deepEqual([reasoning.type, reasoning.state, text.type], ["reasoning", "done", "text"]);
});

test("chat view: a tool streams its input, then completes, titled by its part", async () => {
  const { actions, reads, now } = setup();
  await actions.submit({ text: "tool" });
  const partial = reads
    .flatMap((state) => steps(last(state)))
    .find((step) => step.call.input.state === "streaming");
  assert.equal(partial.status, "running");
  const [step] = steps(last(now()));
  assert.equal(step.status, "complete");
  assert.deepEqual(step.call.output, {
    state: "available",
    value: { path: "src/sign-in.ts", content: "export function signIn() {}" },
  });
  assert.equal(step.call.title, "Read a file");
  assert.equal(step.title, "Read a file");
});

test("chat view: a tool's heading words a call before its part's title", async () => {
  const headed = setup({
    tools: {
      read_file: {
        heading: ({ input, status }) => `${status === "complete" ? "Read" : "Reading"} \`${input.path}\``,
      },
    },
  });
  await headed.actions.submit({ text: "tool" });
  assert.equal(steps(last(headed.now()))[0].call.title, "Read `src/sign-in.ts`");
});

test("chat view: a hidden tool leaves no part", async () => {
  const { actions, now } = setup({ tools: { read_file: { hidden: true } } });
  await actions.submit({ text: "tool" });
  assert.deepEqual(steps(last(now())), []);
  assert.equal(last(now()).parts.at(-1).type, "text");
});

test("chat view: a tool's output-error is the step's error", async () => {
  const { actions, now } = setup();
  await actions.submit({ text: "tool-error" });
  const [step] = steps(last(now()));
  assert.equal(step.status, "error");
  assert.equal(step.call.outcome, "error");
  assert.deepEqual(step.error, { message: "Connection refused" });
});

test("chat view: preliminary output reads preliminary until the last", async () => {
  const { actions, reads, now } = setup();
  await actions.submit({ text: "preliminary" });
  const outputs = reads.flatMap((state) => steps(last(state))).map((step) => step.call.output?.state);
  assert.ok(outputs.includes("preliminary"));
  assert.equal(steps(last(now()))[0].call.output.state, "available");
});

test("chat view: a provider-executed tool completes without an approval", async () => {
  const { actions, now } = setup();
  await actions.submit({ text: "provider" });
  const [step] = steps(last(now()));
  assert.equal(step.status, "complete");
  assert.equal(step.call.approval, undefined);
  assert.deepEqual(step.call.output.value, { hits: 3 });
});

test("chat view: always on a provider-executed tool offers nothing, and warns once", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const agent = createMockAgent();
  const view = createChatView({ tools: { web_search: { always: true } }, approvals: createApprovalRules() });
  const chat = new FixtureChat({ transport: agent.transport });
  await view.actions(chat).submit({ text: "provider" });
  view.read(chat);
  const [step] = steps(last(view.read(chat)));
  assert.equal(step.alwaysScope, undefined);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /web_search/);
});

test("chat view: answer() gives a client tool its output, and the turn goes on", async () => {
  const { actions, chat, now } = setup({ automatic: lastAssistantMessageIsCompleteWithToolCalls });
  await actions.submit({ text: "client" });
  const [asked] = steps(last(now()));
  assert.equal(asked.call.name, "pick_color");
  assert.equal(asked.status, "running");
  await actions.answer(asked.call.toolCallId, { color: "teal" });
  await waitFor(() => chat.status === "ready" && last(now()).parts.at(-1).type === "text");
  const [answered] = steps(last(now()));
  assert.equal(answered.status, "complete");
  assert.deepEqual(answered.call.output, { state: "available", value: { color: "teal" } });
  await assert.rejects(actions.answer("call-unknown", {}), /call-unknown/);
  await assert.rejects(actions.answer(asked.call.toolCallId, { color: "red" }), /isn't waiting/);
});

test("chat view: answerError() fails a client tool with its words", async () => {
  const { actions, now } = setup();
  await actions.submit({ text: "client" });
  const [asked] = steps(last(now()));
  await actions.answerError(asked.call.toolCallId, "The person declined");
  const [failed] = steps(last(now()));
  assert.equal(failed.status, "error");
  assert.deepEqual(failed.error, { message: "The person declined" });
});

test("chat view: sources map to source parts", async () => {
  const { actions, now } = setup();
  await actions.submit({ text: "sources" });
  const source = last(now()).parts.find((part) => part.type === "source");
  assert.deepEqual(source.source, { id: "s1", title: "Docs", url: "https://example.com/docs" });
});

test("chat view: an approval asks with the policy's reason, then Approve runs the tool", async () => {
  const { actions, chat, now } = setup({ automatic: true });
  await actions.submit({ text: "approval" });
  const [asked] = steps(last(now()));
  assert.equal(asked.status, "awaiting-input");
  assert.equal(asked.call.approval.state, "requested");
  assert.equal(asked.call.approval.requestReason, "Deletes a branch on the remote");
  await actions.approve(asked.call.approval, { approvalId: asked.call.approval.approvalId, generation: 0 });
  await waitFor(() => chat.status === "ready" && last(now()).parts.at(-1).type === "text");
  const [ran] = steps(last(now()));
  assert.equal(ran.status, "complete");
  assert.equal(ran.call.approval.state, "responded");
  assert.deepEqual(ran.call.approval.decision, { approved: true });
});

test("chat view: Deny sends its reason", async () => {
  const { actions, chat, now } = setup({ automatic: true });
  await actions.submit({ text: "approval" });
  await actions.deny(steps(last(now()))[0].call.approval, { reason: "Not today" });
  await waitFor(() => chat.status === "ready" && last(now()).parts.at(-1).type === "text");
  const [denied] = steps(last(now()));
  assert.equal(denied.status, "cancelled");
  assert.equal(denied.call.outcome, "denied");
  assert.deepEqual(denied.call.approval.decision, { approved: false, reason: "Not today" });
});

test("chat view: Always allow approves", async () => {
  const { actions, chat, now } = setup({ automatic: true });
  await actions.submit({ text: "approval" });
  await actions.alwaysAllow(steps(last(now()))[0].call.approval, { always: true, scope: "in this chat" });
  await waitFor(() => chat.status === "ready" && last(now()).parts.at(-1).type === "text");
  assert.deepEqual(steps(last(now()))[0].call.approval.decision, { approved: true });
});

test("chat view: automatic approvals and denials map to auto", async () => {
  const approved = setup();
  await approved.actions.submit({ text: "auto-approval" });
  const [ran] = steps(last(approved.now()));
  assert.equal(ran.call.approval.state, "auto");
  assert.deepEqual(ran.call.approval.decision, { approved: true });

  const denied = setup();
  await denied.actions.submit({ text: "denial" });
  const [refused] = steps(last(denied.now()));
  assert.equal(refused.call.approval.state, "auto");
  assert.equal(refused.call.outcome, "denied");
  assert.deepEqual(refused.call.approval.decision, { approved: false, reason: "Tables are never dropped" });
});

test("chat view: stop() marks the turn's message aborted until the next send", async () => {
  const { actions, chat, now } = setup();
  const sending = actions.submit({ text: "endless" });
  await waitFor(() => chat.status === "streaming");
  await actions.stop();
  await sending;
  const stopped = now();
  assert.equal(stopped.running, false);
  assert.equal(last(stopped).role, "assistant");
  assert.equal(last(stopped).status, "aborted");
  assert.equal(last(stopped).parts[0].state, "done");
  assert.equal(last(now()).status, "aborted");

  await actions.submit({ text: "text" });
  const after = now();
  assert.equal(after.messages[1].status, "complete");
  assert.equal(after.messages[1].parts[0].state, "done");
  assert.equal(last(after).status, "complete");
});

test("chat view: a turn the host sends itself clears Stopped too", async () => {
  const { actions, chat, now } = setup();
  const sending = actions.submit({ text: "endless" });
  await waitFor(() => chat.status === "streaming");
  await actions.stop();
  await sending;
  await chat.sendMessage({ text: "text" });
  assert.deepEqual(
    now().messages.map((message) => message.status),
    ["complete", "complete", "complete", "complete"],
  );
});

test("chat view: new options keep the stopped message and word earlier calls again", async () => {
  const { view, actions, chat, now } = setup({ tools: { read_file: { heading: "Read" } } });
  await actions.submit({ text: "tool" });
  const sending = actions.submit({ text: "endless" });
  await waitFor(() => chat.status === "streaming");
  await actions.stop();
  await sending;
  const before = now();
  view.setOptions({ tools: { read_file: { heading: "Read" } } });
  assert.equal(now().messages[1], before.messages[1]);
  view.setOptions({ tools: { read_file: { heading: () => "Read" } } });
  const inline = now();
  view.setOptions({ tools: { read_file: { heading: () => "Read it" } } });
  assert.equal(now().messages[1], inline.messages[1]);
  view.setOptions({ tools: { read_file: { heading: "Read `sign-in.ts`" } } });
  const after = now();
  assert.equal(steps(after.messages[1])[0].call.title, "Read `sign-in.ts`");
  assert.equal(last(after).status, "aborted");
});

test("chat view: an inline preset maps nothing again", async () => {
  const terminal = () => terminalTool({ command: (input) => input.command });
  const { view, actions, now } = setup({ tools: { run_command: terminal() } });
  await actions.submit({ text: "tool" });
  await actions.submit({ text: "text" });
  const before = now();
  view.setOptions({ tools: { run_command: terminal() } });
  assert.equal(now().messages[1], before.messages[1]);
});

test("chat view: terminalTool reads the command, then its output and exit code", async () => {
  const map = terminalTool({
    command: (input) => input.command,
    output: (output) => output.stdout,
    exitCode: (output) => output.code,
  });
  const { actions, chat, now } = setup({ automatic: true });
  await actions.submit({ text: "terminal" });
  const waiting = steps(last(now()))[0];
  assert.deepEqual(terminalProps(map, waiting), {
    command: "npm test",
    output: "",
    exitCode: undefined,
    status: "awaiting-input",
  });
  await toolRendererProps(waiting, actions).approve();
  await waitFor(() => chat.status === "ready" && last(now()).parts.some((part) => part.type === "text"));
  const ran = terminalProps(map, steps(last(now()))[0]);
  assert.equal(ran.exitCode, 1);
  assert.equal(ran.status, "error");
  assert.match(ran.output, /1 failing/);
});

test("chat view: a denied command reads cancelled, though a harness fails its call", () => {
  const map = terminalTool({ command: (input) => input.command });
  const denied = {
    status: "error",
    call: {
      toolCallId: "c",
      name: "bash",
      dynamic: false,
      input: { state: "ready", value: { command: "rm -rf src" } },
      approval: { approvalId: "a", state: "responded", decision: { approved: false } },
    },
  };
  assert.deepEqual(terminalProps(map, denied, { message: "The user denied this tool call" }), {
    command: "rm -rf src",
    output: "",
    exitCode: undefined,
    status: "cancelled",
  });
});

test("chat view: a renderer's Approve and Deny answer only an open request", async () => {
  const sent = [];
  const actions = {
    approve: async (approval) => sent.push(["approve", approval.state]),
    deny: async () => sent.push(["deny"]),
  };
  const step = (state) => ({
    status: "awaiting-input",
    call: {
      toolCallId: "c",
      name: "t",
      dynamic: false,
      input: { state: "ready", value: {} },
      approval: { approvalId: "a", generation: 0, state },
    },
  });
  for (const state of ["expired", "responded", "auto"]) {
    await toolRendererProps(step(state), actions).approve();
    await toolRendererProps(step(state), actions).deny("no");
  }
  await toolRendererProps(step("requested"), actions).approve();
  assert.deepEqual(sent, [["approve", "requested"]]);
});

test("chat view: terminalTool waits for the final output's exit code", () => {
  const map = terminalTool({ command: () => "npm test", exitCode: (output) => output.code });
  const call = (state) => ({
    toolCallId: "c",
    name: "run_command",
    dynamic: false,
    input: { state: "ready", value: {} },
    output: { state, value: { code: 0 } },
  });
  assert.equal(terminalProps(map, { status: "running", call: call("preliminary") }).status, "running");
  assert.equal(terminalProps(map, { status: "complete", call: call("available") }).exitCode, 0);
});

test("chat view: diffTool makes one file, streaming while its input does", async () => {
  const map = diffTool({ path: (input) => input.path, patch: (input) => input.patch });
  const { actions, now } = setup();
  await actions.submit({ text: "patch" });
  const step = steps(last(now()))[0];
  assert.deepEqual(diffFiles(map, step), [
    { path: "src/sign-in.ts", patch: SIGN_IN_PATCH, streaming: false },
  ]);
  const streaming = (value) => ({ ...step, call: { ...step.call, input: { state: "streaming", value } } });
  assert.deepEqual(diffFiles(map, streaming({ path: "src/sign-in.ts" })), [
    { path: "src/sign-in.ts", streaming: true },
  ]);
  assert.deepEqual(diffFiles(map, streaming(undefined)), []);
});

test("chat view: stop() while idle marks nothing", async () => {
  const { actions, now } = setup();
  await actions.submit({ text: "text" });
  await actions.stop();
  assert.equal(last(now()).status, "complete");
});

test("chat view: a failed request shows the error and Retry regenerates", async () => {
  const { actions, calls, now } = setup();
  await actions.submit({ text: "fail" });
  const failed = last(now());
  assert.equal(failed.role, "user");
  assert.equal(failed.status, "error");
  assert.deepEqual(failed.error, { message: "Rate limited" });
  await actions.retry(failed.id);
  assert.deepEqual(calls.regenerate, [[{ messageId: failed.id }]]);
  assert.equal(calls.sendMessage.length, 1);
});

test("chat view: Retry after an approval continues the turn, not regenerates it", async () => {
  const { actions, agent, chat, calls, now } = setup({ automatic: true });
  await actions.submit({ text: "approval" });
  agent.failNext();
  await actions.approve(steps(last(now()))[0].call.approval);
  await waitFor(() => chat.status === "error");
  const failed = last(now());
  assert.equal(failed.status, "error");
  assert.deepEqual(failed.error, { message: "Network error" });
  assert.equal(steps(failed)[0].call.approval.state, "responded");

  await actions.retry(failed.id);
  assert.deepEqual(calls.regenerate, []);
  assert.deepEqual(calls.sendMessage.at(-1), []);
  const continued = last(now());
  assert.equal(continued.id, failed.id);
  assert.equal(continued.status, "complete");
  assert.deepEqual(steps(continued)[0].call.approval.decision, { approved: true });
  assert.equal(continued.parts.at(-1).text, "Merged branches are cleaned up. ");
});

test("chat view: Retry after a tool output continues the turn", async () => {
  const { actions, calls, now } = setup();
  await actions.submit({ text: "tool-fail" });
  const failed = last(now());
  assert.equal(failed.status, "error");
  assert.equal(steps(failed)[0].status, "complete");
  calls.sendMessage.length = 0;
  await actions.retry(failed.id);
  assert.deepEqual(calls.regenerate, []);
  assert.deepEqual(calls.sendMessage, [[]]);
});

test("chat view: an unknown part type is data", () => {
  const view = createChatView();
  const chat = {
    id: "c",
    status: "ready",
    error: undefined,
    messages: [{ id: "a", role: "assistant", parts: [{ type: "x-custom", value: 1 }] }],
  };
  assert.deepEqual(view.read(chat).messages[0].parts, [
    { type: "data", id: "a:0", name: "x-custom", data: { type: "x-custom", value: 1 } },
  ]);
});

for (const snapshot of ["clone", "identity"]) {
  test(`chat view: a chunk keeps every earlier message object (${snapshot} snapshot)`, async () => {
    const { actions, reads } = setup({ snapshot });
    await actions.submit({ text: "text" });
    await actions.submit({ text: "reasoning" });
    const streamed = reads.filter((state) => state.status === "streaming" && state.messages.length === 4);
    assert.ok(streamed.length > 2);
    const [first, ...rest] = streamed;
    for (const state of rest) {
      for (let index = 0; index < 3; index++) assert.equal(state.messages[index], first.messages[index]);
      assert.notEqual(last(state), last(first));
    }
  });
}

for (const snapshot of ["clone", "identity"]) {
  test(`chat view: a turn that streams into an earlier message maps it again (${snapshot} snapshot)`, async () => {
    const messages = [
      { id: "u1", role: "user", parts: [{ type: "text", text: "tool" }] },
      {
        id: "a1",
        role: "assistant",
        parts: [
          { type: "tool-read_file", toolCallId: "c1", state: "input-available", input: { path: "a.ts" } },
        ],
      },
      { id: "u2", role: "user", parts: [{ type: "text", text: "text" }] },
    ];
    let sends = 1;
    const { chat, now } = setup({ snapshot, messages, automatic: () => sends-- > 0 });
    assert.equal(now().messages[1].parts.length, 1);
    await chat.addToolOutput({ tool: "read_file", toolCallId: "c1", output: { path: "a.ts", content: "" } });
    await waitFor(() => chat.status === "ready");
    const raw = chat.messages[1].parts.filter((part) => part.type === "text").map((part) => part.text);
    const mapped = now()
      .messages[1].parts.filter((part) => part.type === "text")
      .map((part) => part.text);
    assert.ok(raw.length > 0);
    assert.deepEqual(mapped, raw);
  });
}

async function waitFor(check) {
  for (let turn = 0; turn < 1000 && !check(); turn++) await new Promise((resolve) => setImmediate(resolve));
  assert.ok(check(), "condition never held");
}

const said = (id, role, text, metadata) => ({ id, role, parts: [{ type: "text", text }], metadata });

test("chat view: history is what the person sent, the same array until they send more", () => {
  const view = createChatView();
  const messages = [said("u1", "user", "First"), said("a1", "assistant", "Hi"), said("u2", "user", "  ")];
  const chat = { messages, status: "ready" };
  const history = view.history(chat);
  assert.deepEqual(history, ["First"]);
  chat.messages = [...messages, said("a2", "assistant", "More")];
  assert.equal(view.history(chat), history);
  chat.messages = [...chat.messages, said("u3", "user", "Second")];
  assert.deepEqual(view.history(chat), ["First", "Second"]);
});

test("chat view: usage is the newest answer's last step and every answer's total, kept while equal", () => {
  const view = createChatView();
  const chat = { messages: [said("u1", "user", "Hi"), said("a1", "assistant", "Hello")], status: "ready" };
  assert.equal(view.usage(chat), undefined);
  const metadata = {
    totalUsage: { inputTokens: 900, outputTokens: 100 },
    usage: { inputTokens: 600, outputTokens: 40 },
  };
  chat.messages = [said("u1", "user", "Hi"), said("a1", "assistant", "Hello", metadata)];
  const usage = view.usage(chat);
  assert.deepEqual(usage, {
    context: { input: 600, output: 40 },
    thread: { input: 900, output: 100 },
    currency: "USD",
  });
  // A chat state copies the streaming message, metadata included, on every chunk.
  chat.messages = [
    said("u1", "user", "Hi"),
    said("a1", "assistant", "Hello", { ...metadata }),
    said("u2", "user", "Again"),
    said("a2", "assistant", ""),
  ];
  assert.equal(view.usage(chat), usage);
});
