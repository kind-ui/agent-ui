import assert from "node:assert/strict";
import { test } from "node:test";
import { createChatView, summarizeTurn } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { usageText } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
import { pricesFromGateway, usageMetadata } from "@kind-ui/agent-ui/adapters/ai-sdk/usage";
import { readUIMessageStream, simulateReadableStream, toUIMessageStream } from "ai";

const usage = (input, output, { read, write, reasoning } = {}) => ({
  inputTokens: input,
  inputTokenDetails: {
    noCacheTokens: input - (read ?? 0) - (write ?? 0),
    cacheReadTokens: read,
    cacheWriteTokens: write,
  },
  outputTokens: output,
  outputTokenDetails: { textTokens: output - (reasoning ?? 0), reasoningTokens: reasoning },
  totalTokens: input + output,
});
const step = (stepUsage, modelId = "openai/gpt-5") => [
  { type: "start-step", request: {}, warnings: [] },
  { type: "text-start", id: "t" },
  { type: "text-delta", id: "t", text: "ok" },
  { type: "text-end", id: "t" },
  {
    type: "finish-step",
    response: { id: "r", modelId, timestamp: new Date(0) },
    usage: stepUsage,
    finishReason: "stop",
    rawFinishReason: "stop",
    providerMetadata: undefined,
    performance: {},
  },
];
// A recorded request: its steps between `start` and `finish`.
const request = (...steps) => [
  { type: "start" },
  ...steps.flatMap((each) => step(each)),
  { type: "finish", finishReason: "stop", rawFinishReason: "stop", totalUsage: usage(0, 0) },
];

/** Streams a request through the AI SDK's own UI stream and client merge, as a route and `useChat` would. */
async function answer(parts, options, message) {
  const stream = toUIMessageStream({
    stream: simulateReadableStream({ chunks: parts, initialDelayInMs: null, chunkDelayInMs: null }),
    messageMetadata: usageMetadata(options),
  });
  let last;
  for await (const each of readUIMessageStream({ message, stream })) last = each;
  return structuredClone(last);
}
const chatOf = (messages) => ({ messages, status: "ready" });
const ask = { id: "u1", role: "user", parts: [{ type: "text", text: "Hi" }] };

test("usage: one step is the context and the turn", async () => {
  const message = await answer(request(usage(1000, 50)));
  assert.equal(typeof message.metadata.createdAt, "number");
  assert.equal(typeof message.metadata.finishedAt, "number");
  assert.equal(Object.keys(message.metadata.runs).length, 1);
  assert.deepEqual(createChatView().usage(chatOf([ask, message])), {
    context: { input: 1000, output: 50 },
    thread: { input: 1000, output: 50 },
    currency: "USD",
  });
});

test("usage: the context is the last step, the turn sums every step", async () => {
  const message = await answer(request(usage(1000, 50, { reasoning: 20 }), usage(1200, 80), usage(1500, 30)));
  // The last step had no reasoning, so the first step's doesn't linger in the merged metadata.
  assert.deepEqual(createChatView().usage(chatOf([ask, message])), {
    context: { input: 1500, output: 30 },
    thread: { input: 3700, output: 160, reasoning: 20 },
    currency: "USD",
  });
  assert.deepEqual(summarizeTurn(message).usage, { input: 3700, output: 160, reasoning: 20 });
});

test("usage: a continuation after an approval keeps the first request's tokens", async () => {
  const first = await answer(request(usage(1000, 50)));
  const message = await answer(request(usage(1400, 60)), {}, first);
  assert.equal(Object.keys(message.metadata.runs).length, 2);
  assert.deepEqual(summarizeTurn(message).usage, { input: 2400, output: 110 });
  assert.deepEqual(createChatView().usage(chatOf([ask, message])).context, { input: 1400, output: 60 });
});

test("usage: prices split cached reads and writes when they're given", async () => {
  const prices = {
    "openai/gpt-5": { input: 0.000002, output: 0.00001, cacheRead: 0.0000002, cacheWrite: 0.0000025 },
  };
  const cached = usage(1000, 100, { read: 600, write: 200 });
  const message = await answer(request(cached), { prices });
  // 200 × 0.000002 + 600 × 0.0000002 + 200 × 0.0000025 + 100 × 0.00001
  assert.ok(Math.abs(summarizeTurn(message).cost - 0.00202) < 1e-12);
  assert.deepEqual(summarizeTurn(message).usage, { input: 1000, output: 100, cached: 600 });
  // Without cache prices, every input token is priced as input.
  const plain = await answer(request(cached), {
    prices: { "openai/gpt-5": { input: 0.000002, output: 0.00001 } },
  });
  assert.ok(Math.abs(summarizeTurn(plain).cost - 0.003) < 1e-12);
});

test("usage: the thread's cost needs every answer priced", async () => {
  const prices = { "openai/gpt-5": { input: 0.000001, output: 0.000001 } };
  const priced = await answer(request(usage(1000, 0)), { prices });
  const again = await answer(request(usage(2000, 0)), { prices });
  const view = createChatView();
  assert.ok(Math.abs(view.usage(chatOf([ask, priced, ask, again])).cost - 0.003) < 1e-12);
  const unpriced = await answer(request(usage(10, 0)), { prices, model: "unknown/model" });
  assert.equal(unpriced.metadata.model, "unknown/model");
  assert.equal(view.usage(chatOf([ask, priced, ask, unpriced])).cost, undefined);
});

test("usage: without prices or price there's no cost", async () => {
  const message = await answer(request(usage(1000, 50)));
  assert.equal("cost" in Object.values(message.metadata.runs)[0], false);
  assert.equal(summarizeTurn(message).cost, undefined);
});

test("usage: the host's price wins over prices, and undefined falls back to them", async () => {
  const prices = { "openai/gpt-5": { input: 0.000001, output: 0.000001 } };
  const message = await answer(request(usage(1000, 0), usage(1000, 0)), {
    prices,
    price: () => 0.5,
  });
  assert.equal(summarizeTurn(message).cost, 1);
  const fallback = await answer(request(usage(1000, 0)), { prices, price: () => undefined });
  assert.ok(Math.abs(summarizeTurn(fallback).cost - 0.001) < 1e-12);
});

test("usage: a 0.10 message with only totalUsage, or only usage, reads as before", () => {
  const total = { ...ask, id: "a1", role: "assistant", metadata: { totalUsage: usage(900, 100) } };
  const perStep = { ...ask, id: "a1", role: "assistant", metadata: { usage: usage(600, 40) } };
  assert.deepEqual(createChatView().usage(chatOf([ask, total])), {
    context: { input: 900, output: 100 },
    thread: { input: 900, output: 100 },
    currency: "USD",
  });
  assert.deepEqual(createChatView().usage(chatOf([ask, perStep])).context, { input: 600, output: 40 });
  assert.deepEqual(summarizeTurn(perStep).usage, { input: 600, output: 40 });
});

test("pricesFromGateway: parses per-token strings and skips models without pricing", () => {
  assert.deepEqual(
    pricesFromGateway([
      {
        id: "anthropic/claude-sonnet-5",
        pricing: {
          input: "0.000003",
          output: "0.000015",
          cachedInputTokens: "0.0000003",
          cacheCreationInputTokens: "0.00000375",
        },
      },
      { id: "openai/gpt-5", pricing: { input: "0.00000125", output: "0.00001" } },
      { id: "local/free", pricing: null },
      { id: "local/none" },
      { id: "broken/model", pricing: { input: "n/a", output: "0.1" } },
    ]),
    {
      "anthropic/claude-sonnet-5": {
        input: 0.000003,
        output: 0.000015,
        cacheRead: 0.0000003,
        cacheWrite: 0.00000375,
      },
      "openai/gpt-5": { input: 0.00000125, output: 0.00001 },
    },
  );
});

test("usageText: a turn's tokens, and its cost once priced", () => {
  assert.equal(usageText({}), undefined);
  assert.equal(usageText({ usage: { input: 12_000, output: 300 } }), "12.3K tokens");
  assert.equal(usageText({ usage: { input: 900, output: 40 }, cost: 0.0372 }), "940 tokens · $0.04");
  assert.equal(usageText({ usage: { input: 900, output: 40 }, cost: 0.002 }), "940 tokens · <$0.01");
});

test("usage: a steered turn's tokens go with its last piece, which settles with the turn", () => {
  const view = createChatView();
  const answer = (runs, finishedAt) => ({
    id: "a1",
    role: "assistant",
    metadata: { createdAt: 0, runs, ...(finishedAt && { finishedAt }) },
    parts: [
      { type: "text", text: "Looking.", state: "done" },
      { type: "steering-message", id: "s1", parts: [{ type: "text", text: "Shorter." }] },
      { type: "text", text: "Done.", state: "done" },
    ],
  });
  const run = (input) => ({ usage: { inputTokens: input, outputTokens: 0 } });
  const streaming = view.read({ messages: [ask, answer({ r1: run(1000) })], status: "streaming" }).messages;
  assert.deepEqual(
    streaming.map(({ id, summary }) => [id, summary?.usage]),
    [
      ["u1", undefined],
      ["a1", undefined],
      ["a1:steer:s1", undefined],
      ["a1:after:s1", { input: 1000, output: 0 }],
    ],
  );
  const settled = view.read({
    messages: [ask, answer({ r1: run(50_000) }, 9_000)],
    status: "ready",
  }).messages;
  assert.deepEqual(settled.at(-1).summary.usage, { input: 50_000, output: 0 });
  assert.equal(settled[1].summary.usage, undefined);
});
