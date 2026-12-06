import assert from "node:assert/strict";
import { test } from "node:test";
import { createChatView, fromUIMessages } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { FixtureChat } from "../fixtures/shared/ai-sdk.ts";

// A recorded UI message stream, as `toUIMessageStream` sends a run that `experimental_createSteering` steered.
function recorded() {
  let controller;
  const transport = {
    sendMessages: async () =>
      new ReadableStream({
        start(each) {
          controller = each;
        },
      }),
    reconnectToStream: async () => null,
  };
  return {
    transport,
    push: (...chunks) => {
      for (const chunk of chunks) controller.enqueue(chunk);
    },
    close: () => controller.close(),
  };
}

const text = (id, delta) => [
  { type: "text-start", id },
  { type: "text-delta", id, delta },
];
const steer = (id, words) => ({ type: "steering-message", id, parts: [{ type: "text", text: words }] });

function setup() {
  const stream = recorded();
  const view = createChatView();
  const chat = new FixtureChat({ id: "chat-1", transport: stream.transport });
  return { ...stream, view, chat, read: () => view.read(chat) };
}

const words = (message) =>
  message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");

test("steering: a steered message reads as the user's turn where the model saw it", async () => {
  const { chat, push, close, read } = setup();
  void chat.sendMessage({ text: "What's the weather in Paris?" });
  await waitFor(() => chat.status === "submitted");
  push(
    { type: "start", messageId: "m1" },
    { type: "start-step" },
    ...text("t1", "Checking Paris, France. "),
    { type: "text-end", id: "t1" },
    { type: "finish-step" },
  );
  await waitFor(() => words(read().messages.at(-1)) === "Checking Paris, France. ");
  const before = read().messages.at(-1);
  assert.equal(before.id, "m1");
  push(steer("s1", "Use Paris, Texas instead."), { type: "start-step" }, ...text("t2", "Paris, Texas is "));
  await waitFor(() => words(read().messages.at(-1)) === "Paris, Texas is ");

  const { messages } = read();
  assert.deepEqual(
    messages.map(({ id, role }) => [id, role]),
    [
      [chat.messages[0].id, "user"],
      ["m1", "assistant"],
      ["m1:steer:s1", "user"],
      ["m1:after:s1", "assistant"],
    ],
  );
  assert.equal(messages[1].parts[0].id, before.parts[0].id, "the text before the steer keeps its part id");
  assert.equal(words(messages[1]), "Checking Paris, France. ");
  assert.equal(messages[1].status, "complete");
  assert.equal(words(messages[2]), "Use Paris, Texas instead.");
  assert.equal(messages[3].status, "streaming");

  push({ type: "text-delta", id: "t2", delta: "sunny." });
  await waitFor(() => words(read().messages.at(-1)) === "Paris, Texas is sunny.");
  const next = read().messages;
  assert.equal(next[1], messages[1], "the text before the steer keeps its object");
  assert.equal(next[2], messages[2], "the steer keeps its object");
  assert.notEqual(next[3], messages[3]);

  push({ type: "text-end", id: "t2" }, { type: "finish-step" }, { type: "finish" });
  close();
  await waitFor(() => chat.status === "ready");
  const done = read().messages;
  assert.equal(done.length, 4);
  assert.equal(done[3].status, "complete");
});

test("steering: Retry after a steer continues the AI SDK's message, keeping the steer", async () => {
  const { chat, push, close, view, read } = setup();
  void chat.sendMessage({ text: "Weather?" });
  await waitFor(() => chat.status === "submitted");
  push({ type: "start", messageId: "m1" }, ...text("t1", "Checking. "), steer("s1", "Texas."), {
    type: "error",
    errorText: "Rate limited",
  });
  close();
  await waitFor(() => chat.status === "error");
  const failed = read().messages.at(-1);
  assert.equal(failed.id, "m1:after:s1");
  assert.equal(failed.status, "error");
  const calls = [];
  chat.regenerate = async (options) => void calls.push(["regenerate", options]);
  chat.sendMessage = async (message) => void calls.push(["sendMessage", message]);
  await view.actions(chat).retry(failed.id);
  assert.deepEqual(calls, [["sendMessage", undefined]]);
});

test("steering: a message stopped right after a steer adds no empty answer", () => {
  const messages = fromUIMessages([
    {
      id: "m1",
      role: "assistant",
      parts: [
        { type: "text", text: "Checking.", state: "done" },
        { type: "steering-message", id: "s1", parts: [{ type: "text", text: "Texas." }] },
      ],
    },
  ]);
  assert.deepEqual(
    messages.map(({ id }) => id),
    ["m1", "m1:steer:s1"],
  );
});

test("steering: a steer before any output adds no empty assistant row", () => {
  const messages = fromUIMessages([
    {
      id: "m1",
      role: "assistant",
      parts: [
        { type: "step-start" },
        { type: "steering-message", id: "s1", parts: [{ type: "text", text: "Shorter, please." }] },
        { type: "step-start" },
        { type: "text", text: "Done.", state: "done" },
      ],
    },
  ]);
  assert.deepEqual(
    messages.map(({ id, role }) => [id, role]),
    [
      ["m1:steer:s1", "user"],
      ["m1:after:s1", "assistant"],
    ],
  );
  assert.equal(messages[0].parts[0].text, "Shorter, please.");
});

async function waitFor(check) {
  for (let turn = 0; turn < 1000 && !check(); turn++) await new Promise((resolve) => setImmediate(resolve));
  assert.ok(check(), "condition never held");
}
