import assert from "node:assert/strict";
import { test } from "node:test";
import { createChatView, summarizeTurn } from "@kind-ui/agent-ui/adapters/ai-sdk";
import {
  artifactsOf,
  chatGroup,
  createNewSince,
  workParts,
} from "@kind-ui/agent-ui/adapters/ai-sdk/internal";

const tool = (id, state, extra = {}) => ({
  type: "tool-read_file",
  toolCallId: id,
  state,
  input: { path: `${id}.ts` },
  ...(state === "output-available" && { output: "…" }),
  ...extra,
});
const turn = (parts, metadata) => ({ id: "a1", role: "assistant", parts, ...(metadata && { metadata }) });
const chatOf = (messages, status = "ready") => ({
  id: "chat",
  messages,
  status,
  error: undefined,
  sendMessage: async () => {},
  regenerate: async () => {},
  stop: async () => {},
  addToolApprovalResponse: () => {},
});

test("summary: a turn's status follows the aggregate order", () => {
  const parts = [
    { type: "step-start" },
    tool("a", "output-available"),
    tool("b", "output-error", { errorText: "No such file" }),
    { type: "step-start" },
    tool("c", "input-available"),
  ];
  const running = summarizeTurn(turn(parts), { status: "streaming" });
  assert.equal(running.status, "error");
  assert.equal(running.steps, 2);
  assert.deepEqual(
    running.items.map((item) => [item.id, item.status, item.kind]),
    [
      ["a", "complete", "read_file"],
      ["b", "error", "read_file"],
      ["c", "running", "read_file"],
    ],
  );
  // Every tool done while the turn still streams its answer: the work is under way.
  assert.equal(
    summarizeTurn(turn([tool("a", "output-available")]), { status: "streaming" }).status,
    "running",
  );
  assert.equal(summarizeTurn(turn([tool("a", "output-available")])).status, "complete");
  // A stopped turn's unfinished calls never finish.
  const stopped = summarizeTurn(turn([tool("a", "output-available"), tool("c", "input-available")]), {
    stopped: true,
  });
  assert.equal(stopped.status, "cancelled");
  assert.equal(stopped.needsYou, 0);
});

test("summary: an open approval or a client tool waiting on its output needs you", () => {
  const approval = tool("a", "approval-requested", { approval: { id: "ap1" } });
  const asking = summarizeTurn(turn([tool("z", "output-available"), approval]), { status: "ready" });
  assert.equal(asking.status, "awaiting-input");
  assert.equal(asking.needsYou, 1);
  // A client tool, one without `execute`, waits at `input-available` once the turn has ended.
  const client = summarizeTurn(turn([tool("b", "input-available")]), { status: "ready" });
  assert.equal(client.status, "awaiting-input");
  assert.equal(client.needsYou, 1);
  // While the turn runs, the same call is running.
  assert.equal(summarizeTurn(turn([tool("b", "input-available")]), { status: "streaming" }).needsYou, 0);
  // A turn the chat has moved past was left, not waiting: a stopped or failed one doesn't come to need you.
  const view = createChatView();
  const left = turn([tool("b", "input-available")]);
  assert.equal(view.read(chatOf([left], "ready")).messages[0].summary.needsYou, 1);
  const later = view.read(chatOf([left, { id: "u1", role: "user", parts: [] }], "submitted"));
  assert.equal(later.messages[0].summary.status, "cancelled");
  assert.equal(later.messages[0].summary.needsYou, 0);
});

test("summary: elapsed time comes from metadata.createdAt, and is absent without it", () => {
  const parts = [tool("a", "output-available")];
  assert.equal(summarizeTurn(turn(parts)).durationSeconds, undefined);
  assert.equal(summarizeTurn(turn(parts, { createdAt: 1_000 })).durationSeconds, undefined);
  assert.equal(summarizeTurn(turn(parts, { createdAt: 1_000, finishedAt: 241_000 })).durationSeconds, 240);
  assert.equal(
    summarizeTurn(turn(parts, { createdAt: "2026-12-05T10:00:00Z", finishedAt: "2026-12-05T10:01:30Z" }))
      .durationSeconds,
    90,
  );
  // While running, elapsed counts to `now`, only when it's given.
  const live = turn([tool("a", "input-available")], { createdAt: 1_000 });
  assert.equal(summarizeTurn(live, { status: "streaming" }).durationSeconds, undefined);
  assert.equal(summarizeTurn(live, { status: "streaming", now: 31_000 }).durationSeconds, 30);
});

test("summary: usage reads metadata.totalUsage or usage", () => {
  const sdkUsage = {
    inputTokens: 1200,
    outputTokens: 300,
    totalTokens: 1500,
    inputTokenDetails: { noCacheTokens: 200, cacheReadTokens: 1000, cacheWriteTokens: 0 },
    outputTokenDetails: { textTokens: 250, reasoningTokens: 50 },
  };
  const expected = { input: 1200, output: 300, reasoning: 50, cached: 1000 };
  assert.deepEqual(summarizeTurn(turn([], { totalUsage: sdkUsage })).usage, expected);
  assert.deepEqual(summarizeTurn(turn([], { usage: sdkUsage })).usage, expected);
  assert.deepEqual(summarizeTurn(turn([], { usage: { inputTokens: 5, outputTokens: 7 } })).usage, {
    input: 5,
    output: 7,
  });
  assert.equal(summarizeTurn(turn([])).usage, undefined);
});

test("summary: a summary keeps its object while a chunk doesn't change it", () => {
  const view = createChatView();
  const before = [
    { type: "step-start" },
    tool("a", "output-available"),
    { type: "text", text: "Done", state: "streaming" },
  ];
  const first = view.read(chatOf([turn(before)], "streaming")).messages[0].summary;
  const chunk = [...before.slice(0, 2), { type: "text", text: "Done reading", state: "streaming" }];
  const second = view.read(chatOf([turn(chunk)], "streaming")).messages[0].summary;
  assert.equal(second, first);
  assert.equal(second.items, first.items);
  const next = [...chunk, tool("b", "input-streaming")];
  const third = view.read(chatOf([turn(next)], "streaming")).messages[0].summary;
  assert.notEqual(third, first);
  assert.equal(third.items.length, 2);
  // `previous` keeps a summary the caller holds while nothing in it changed.
  const kept = summarizeTurn(turn(chunk), { status: "streaming" });
  assert.equal(summarizeTurn(turn(before), { status: "streaming", previous: kept }), kept);
});

test("summary: the view's items take the tools' `summary` words and targets", () => {
  const read = { live: "Reading", done: "Read", one: "file", many: "files", target: (input) => input.path };
  const view = createChatView({ tools: { read_file: { summary: read } } });
  const message = view.read(
    chatOf([turn([tool("a", "output-available"), tool("b", "input-available")])], "streaming"),
  ).messages[0];
  assert.deepEqual(
    message.summary.items.map((item) => [item.target, item.kind]),
    [
      ["a.ts", "read_file"],
      ["b.ts", "read_file"],
    ],
  );
  assert.equal(message.summary.kinds.read_file, read);
});

test("summary: workParts folds everything up to the last tool, and leaves the answer", () => {
  const parts = [
    { type: "text", id: "1" },
    { type: "step", id: "2", step: { kind: "tool" } },
    { type: "text", id: "3" },
    { type: "step", id: "4", step: { kind: "tool" } },
    { type: "text", id: "5" },
  ];
  const { work, after } = workParts(parts);
  assert.deepEqual(
    work.map((part) => part.id),
    ["1", "2", "3", "4"],
  );
  assert.deepEqual(
    after.map((part) => part.id),
    ["5"],
  );
  assert.deepEqual(workParts([{ type: "text", id: "1" }]).work, []);
  // While the turn streams, a part already in the group stays there as the next tool arrives.
  assert.deepEqual(
    workParts(parts, true).work.map((part) => part.id),
    ["1", "2", "3", "4", "5"],
  );
  assert.deepEqual(workParts([{ type: "text", id: "1" }], true).work, []);
});

test("summary: a turn's time counts from its first request, across an approval's continuation", () => {
  // As a harness route writes it: each request's `start` writes `createdAt`, so the continuation overwrites it.
  const view = createChatView();
  const approval = tool("a", "approval-requested", { approval: { id: "ap1" } });
  const paused = view.read(chatOf([turn([approval], { createdAt: 1_000, finishedAt: 3_000 })])).messages[0];
  assert.equal(paused.summary.durationSeconds, 2);
  const done = view.read(
    chatOf([turn([tool("a", "output-available")], { createdAt: 4_000, finishedAt: 8_000 })]),
  ).messages[0];
  assert.equal(done.summary.durationSeconds, 7);
});

test("summary: grouping is on unless false, and names up to three kinds of work", () => {
  assert.deepEqual(chatGroup(undefined), { maxClauses: 3 });
  assert.deepEqual(chatGroup(true), { maxClauses: 3 });
  assert.deepEqual(chatGroup({ minItems: 1 }), { maxClauses: 3, minItems: 1 });
  assert.equal(chatGroup(false), undefined);
});

test("summary: thinking that streams after the last tool stays out of the fold until it's done", () => {
  const parts = [
    { type: "reasoning", id: "1", state: "done" },
    { type: "step", id: "2", step: { kind: "tool" } },
    { type: "reasoning", id: "3", state: "streaming" },
  ];
  const live = workParts(parts, true);
  assert.deepEqual(
    live.work.map((part) => part.id),
    ["1", "2"],
  );
  assert.deepEqual(
    live.after.map((part) => part.id),
    ["3"],
  );
  const done = [...parts.slice(0, 2), { type: "reasoning", id: "3", state: "done" }];
  assert.deepEqual(
    workParts(done, true).work.map((part) => part.id),
    ["1", "2", "3"],
  );
});

test("summary: a tool's artifact is found among the parts, by its renderer", () => {
  const view = createChatView();
  const message = view.read(chatOf([turn([tool("a", "output-available")])])).messages[0];
  const artifact = () => "doc";
  const found = artifactsOf(message.parts, { tools: { read_file: { artifact } } });
  assert.deepEqual(
    found.map(({ step, renderer }) => [step.call.toolCallId, renderer.artifact]),
    [["a", artifact]],
  );
  assert.deepEqual(artifactsOf(message.parts, { tools: {} }), []);
});

test("summary: once the turn ends, thinking right after the last tool folds with it", () => {
  const parts = [
    { type: "step", id: "1", step: { kind: "tool" } },
    { type: "reasoning", id: "2", state: "done" },
    { type: "text", id: "3" },
  ];
  assert.deepEqual(
    workParts(parts).after.map((part) => part.id),
    ["3"],
  );
});

test("createNewSince finds the first message after the last one seen, by id or by time, once per visit", () => {
  const messages = [
    { id: "a", metadata: { createdAt: "2026-12-01T10:00:00Z" } },
    { id: "b", metadata: { createdAt: "2026-12-01T10:05:00Z" } },
    { id: "b:steer:s1" },
    { id: "c", metadata: { createdAt: "2026-12-02T09:00:00Z" } },
  ];
  const find = (seen) => createNewSince()(messages, seen);
  assert.equal(find({ id: "a" }), 1);
  // A message split around a steer counts as seen with all its pieces.
  assert.equal(find({ id: "b" }), 3);
  assert.equal(find({ id: "c" }), undefined);
  assert.equal(find({ id: "gone" }), undefined);
  assert.equal(find({ at: new Date("2026-12-01T10:01:00Z") }), 1);
  assert.equal(find({ at: "2026-12-01T12:00:00Z" }), 3);
  assert.equal(find({ at: Date.parse("2026-12-03T00:00:00Z") }), undefined);
  assert.equal(find({}), undefined);
  // Nothing was new on arrival: a message sent during the visit doesn't take the divider.
  const visit = createNewSince();
  assert.equal(visit(messages, { id: "c" }), undefined);
  assert.equal(visit([...messages, { id: "d" }], { id: "c" }), undefined);
  // Older messages loaded above move it with its message.
  const older = createNewSince();
  assert.equal(older(messages, { id: "a" }), 1);
  assert.equal(older([{ id: "z" }, ...messages], { id: "a" }), 2);
});
