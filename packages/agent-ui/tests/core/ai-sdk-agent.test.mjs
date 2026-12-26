import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { agentUIStream } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/agent";
import { acp } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/agent/acp";
import { claudeCode } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/agent/claude-code";
import { codex } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/agent/codex";
import { readUIMessageStream, simulateReadableStream, toUIMessageStream } from "ai";

// `fullStream` parts recorded from each published harness adapter's own translation code (see each file's `adapter`).
const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/harness-raw/${name}.json`, import.meta.url), "utf8"));
const ACP = fixture("acp");
const CODEX = fixture("codex");
const CLAUDE_CODE = fixture("claude-code");

test("agent fixtures: recorded from the published harness versions", () => {
  assert.deepEqual(ACP.adapter, {
    "@ai-sdk/harness-acp": "1.0.166",
    "@ai-sdk/harness": "2.0.14",
    "@agentclientprotocol/sdk": "1.9.0",
  });
  assert.deepEqual(CODEX.adapter, { "@ai-sdk/harness-codex": "2.0.14", "@ai-sdk/harness": "2.0.14" });
  assert.deepEqual(CLAUDE_CODE.adapter, {
    "@ai-sdk/harness-claude-code": "2.0.14",
    "@ai-sdk/harness": "2.0.14",
    "@anthropic-ai/claude-agent-sdk": "0.3.353",
  });
});

const streamOf = (parts) =>
  simulateReadableStream({ chunks: parts, initialDelayInMs: null, chunkDelayInMs: null });
const read = async (stream) => {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return chunks;
};
/** Runs a turn through the adapter and the AI SDK's own UI stream and client merge, as a route and `useChat` would. */
async function message(parts, extras) {
  const stream = agentUIStream({
    stream: streamOf(parts),
    extras,
    convert: (each) => toUIMessageStream({ stream: each }),
  });
  let last;
  for await (const each of readUIMessageStream({ stream })) last = each;
  return structuredClone(last);
}
const data = (chunks, type) =>
  chunks.filter((chunk) => chunk.type === type).map(({ id, data }) => ({ id, data }));
const last = (chunks, type, id) => data(chunks, type).findLast((chunk) => chunk.id === id)?.data;

test("agentUIStream: without extras, the SDK's own conversion is unchanged", async () => {
  const convert = (each) => toUIMessageStream({ stream: each });
  assert.deepEqual(
    await read(agentUIStream({ stream: streamOf(ACP.stream), extras: [], convert })),
    await read(convert(streamOf(ACP.stream))),
  );
});

test("agentUIStream: hands the converter every part as it came, raw parts too", async () => {
  const seen = [];
  const stream = agentUIStream({
    stream: streamOf(ACP.stream),
    extras: [acp()],
    convert: (each) => each.pipeThrough(new TransformStream({ transform: (part) => void seen.push(part) })),
  });
  await read(stream);
  assert.deepEqual(
    seen.filter((part) => part.type !== "custom"),
    ACP.stream,
  );
});

test("agentUIStream: data parts land where their event was, between the SDK's own parts", async () => {
  const result = await message(ACP.stream, [acp()]);
  assert.deepEqual(
    result.parts.map((part) => part.type),
    ["text", "data-plan", "data-terminal", "dynamic-tool", "data-usage", "data-plan", "text"],
  );
  const tool = result.parts.find((part) => part.type === "dynamic-tool");
  assert.equal(tool.toolCallId, "call_1");
  assert.equal(tool.state, "output-error");
});

test("acp: a plan keeps its order and maps each status", async () => {
  const chunks = await read(
    agentUIStream({
      stream: streamOf(ACP.stream),
      extras: [acp()],
      convert: (each) => toUIMessageStream({ stream: each }),
    }),
  );
  const plans = data(chunks, "data-plan").filter((chunk) => chunk.id === "plan");
  assert.deepEqual(plans[0].data, {
    items: [
      { id: "0", title: "Run the test suite", status: "running" },
      { id: "1", title: "Fix the failing assertion", status: "pending" },
      { id: "2", title: "Run the tests again", status: "pending" },
    ],
  });
  assert.deepEqual(
    plans[1].data.items.map((item) => item.status),
    ["complete", "running", "pending"],
  );
});

test("acp: a plan with an id is its own part, and empties when it's removed", async () => {
  const chunks = await read(
    agentUIStream({
      stream: streamOf(ACP.stream),
      extras: [acp()],
      convert: (each) => toUIMessageStream({ stream: each }),
    }),
  );
  assert.deepEqual(
    data(chunks, "data-plan").filter((chunk) => chunk.id === "plan:review"),
    [
      { id: "plan:review", data: { items: [{ id: "0", title: "Review the diff", status: "pending" }] } },
      { id: "plan:review", data: { items: [] } },
    ],
  );
});

test("acp: usage is one snapshot that each update replaces", async () => {
  const chunks = await read(
    agentUIStream({
      stream: streamOf(ACP.stream),
      extras: [acp()],
      convert: (each) => toUIMessageStream({ stream: each }),
    }),
  );
  const usage = data(chunks, "data-usage");
  assert.deepEqual(usage[0], {
    id: "usage",
    data: { context: { used: 53000, size: 200000 }, cost: { amount: 0.42, currency: "USD" } },
  });
  assert.deepEqual(last(chunks, "data-usage", "usage"), {
    context: { used: 61000, size: 200000 },
    cost: { amount: 0.51, currency: "USD" },
    tokens: { total: 64000, input: 60000, output: 4000 },
  });
});

test("acp: a terminal is a reference with its tool call's status, never a transcript", async () => {
  const chunks = await read(
    agentUIStream({
      stream: streamOf(ACP.stream),
      extras: [acp()],
      convert: (each) => toUIMessageStream({ stream: each }),
    }),
  );
  assert.deepEqual(data(chunks, "data-terminal"), [
    {
      id: "term_1",
      data: { terminalId: "term_1", toolCallId: "call_1", title: "npm test", status: "pending" },
    },
    {
      id: "term_1",
      data: { terminalId: "term_1", toolCallId: "call_1", title: "npm test", status: "running" },
    },
    {
      id: "term_1",
      data: { terminalId: "term_1", toolCallId: "call_1", title: "npm test", status: "error" },
    },
  ]);
});

test("codex: subagents by thread, with their status, text and failure", async () => {
  const chunks = await read(
    agentUIStream({
      stream: streamOf(CODEX.stream),
      extras: [codex()],
      convert: (each) => toUIMessageStream({ stream: each }),
    }),
  );
  assert.deepEqual(last(chunks, "data-subagent", "thr_sub"), {
    id: "thr_sub",
    label: "Find the failing tests",
    agentName: "explorer",
    status: "complete",
    result: "Two tests fail in auth.test.ts.",
  });
  assert.deepEqual(last(chunks, "data-subagent", "thr_sub2"), {
    id: "thr_sub2",
    label: "Check the lint config",
    status: "error",
    error: "Rate limited",
  });
  assert.deepEqual(
    data(chunks, "data-subagent")
      .filter((chunk) => chunk.id === "thr_sub")
      .map((chunk) => chunk.data.status),
    ["running", "running", "running", "running", "running", "running", "complete", "complete"],
  );
});

test("claude code: task progress, the permission mode and killed tasks", async () => {
  const chunks = await read(
    agentUIStream({
      stream: streamOf(CLAUDE_CODE.stream),
      extras: [claudeCode()],
      convert: (each) => toUIMessageStream({ stream: each }),
    }),
  );
  assert.deepEqual(
    data(chunks, "data-mode").map((chunk) => chunk.data),
    [{ mode: "default" }, { mode: "acceptEdits" }],
  );
  assert.deepEqual(data(chunks, "data-subagent")[0], {
    id: "toolu_1",
    data: { id: "toolu_1", label: "Find the failing tests", agentName: "Explore", durationSeconds: 4.1 },
  });
  assert.deepEqual(data(chunks, "data-subagent")[1].data.result, "Found two failing tests");
  // The killed task is the same task as the progress, so it keeps the tool call's id.
  assert.deepEqual(last(chunks, "data-subagent", "toolu_1"), {
    id: "toolu_1",
    label: "Find the failing tests",
    agentName: "Explore",
    durationSeconds: 9.8,
    result: "Found two failing tests",
    status: "cancelled",
  });
  // Forwarded subagent messages aren't task events; the SDK drops them.
  assert.equal(data(chunks, "data-subagent").length, 3);
});

const strange = [
  null,
  "text",
  42,
  [],
  {},
  { sessionUpdate: "plan" },
  { sessionUpdate: "plan", entries: [null, { content: 1, status: "done" }] },
  { sessionUpdate: "plan_update", plan: { type: "markdown", planId: "p", content: "# Plan" } },
  { sessionUpdate: "usage_update", used: "lots" },
  { sessionUpdate: "tool_call_update", toolCallId: "nope", status: "completed" },
  { sessionUpdate: "tool_call", content: [{ type: "terminal" }] },
  { sessionUpdate: "a_future_update", value: 1 },
  { stopReason: "end_turn", usage: null },
  { method: "turn/completed", params: null },
  { method: "turn/completed", params: { threadId: "t", turn: null } },
  { method: "item/started", params: { item: { type: "collabAgentToolCall", receiverThreadIds: "t" } } },
  { method: "item/agentMessage/delta", params: { delta: "x" } },
  { method: "a/future/method", params: {} },
  { type: "system", subtype: "task_progress" },
  { type: "system", subtype: "background_tasks_killed", tasks: [null, 1] },
  { type: "system", subtype: "init", permissionMode: 3 },
  { type: "system", subtype: "a_future_subtype" },
];

test("extras: skip events they don't know, and never throw", async () => {
  const parts = strange.map((rawValue) => ({ type: "raw", rawValue }));
  for (const extra of [acp(), codex(), claudeCode()]) {
    const chunks = await read(
      agentUIStream({
        stream: streamOf(parts),
        extras: [extra],
        convert: (each) => toUIMessageStream({ stream: each }),
      }),
    );
    assert.deepEqual(
      chunks.filter((chunk) => chunk.type.startsWith("data-")),
      [],
    );
  }
});

test("extras: each instance keeps its own state", async () => {
  const run = async () =>
    read(
      agentUIStream({
        stream: streamOf(CODEX.stream.slice(0, 1)),
        extras: [codex()],
        convert: (each) => toUIMessageStream({ stream: each }),
      }),
    );
  assert.deepEqual(await run(), await run());
});

test("agentUIStream: a message reads the data parts as the client keeps them", async () => {
  const result = await message(CODEX.stream, [codex()]);
  assert.deepEqual(
    result.parts.filter((part) => part.type === "data-subagent").map((part) => [part.id, part.data.status]),
    [
      ["thr_sub", "complete"],
      ["thr_sub2", "error"],
    ],
  );
});
