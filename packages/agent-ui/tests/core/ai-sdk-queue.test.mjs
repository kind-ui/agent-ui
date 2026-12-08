import assert from "node:assert/strict";
import { test } from "node:test";
import { createChatView } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { FixtureChat } from "../fixtures/shared/ai-sdk.ts";

// A transport whose every request streams what the test pushes, so a turn runs until the test ends it.
function recorded() {
  const requests = [];
  const transport = {
    sendMessages: async ({ messages }) =>
      new ReadableStream({
        start(controller) {
          requests.push({ messages, controller });
        },
      }),
    reconnectToStream: async () => null,
  };
  const last = () => requests.at(-1).controller;
  return {
    transport,
    requests,
    push: (...chunks) => {
      for (const chunk of chunks) last().enqueue(chunk);
    },
    finish: (id, words) => {
      const controller = last();
      for (const chunk of [
        { type: "start", messageId: id },
        { type: "text-start", id: `${id}-t` },
        { type: "text-delta", id: `${id}-t`, delta: words },
        { type: "text-end", id: `${id}-t` },
        { type: "finish" },
      ])
        controller.enqueue(chunk);
      controller.close();
    },
  };
}

function setup({ queue = true, steer } = {}) {
  const stream = recorded();
  const chat = new FixtureChat({ id: "chat-1", transport: stream.transport, experimental_queue: queue });
  const view = createChatView();
  const actions = view.actions(chat, { queue, steer });
  return { ...stream, chat, view, actions, read: () => view.read(chat) };
}

const textOf = (message) =>
  message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");

const lastUserText = (request) => textOf(request.messages.findLast((message) => message.role === "user"));

test("queue: submit settles once the AI SDK has the message, and sending while a turn runs queues it", async () => {
  const { chat, actions, read, requests } = setup();
  await actions.submit({ text: "First" });
  // The turn it started is still running, yet the composer isn't held.
  assert.equal(textOf(chat.messages.at(-1)), "First");
  await waitFor(() => chat.status === "submitted" && requests.length === 1);

  await actions.submit({ text: "Second" });
  await actions.submit({ text: "Third" });
  assert.deepEqual(
    read().queued.map(({ title, status }) => [title, status]),
    [
      ["Second", "pending"],
      ["Third", "pending"],
    ],
  );
  const items = read().queued;
  assert.equal(read().queued, items, "the items keep their array while the queue doesn't change");
});

test("queue: it drains in order, one turn each", async () => {
  const { chat, actions, finish, requests } = setup();
  await actions.submit({ text: "One" });
  await waitFor(() => requests.length === 1);
  await actions.submit({ text: "Two" });
  await actions.submit({ text: "Three" });
  finish("a1", "1");
  await waitFor(() => requests.length === 2);
  assert.equal(lastUserText(requests[1]), "Two");
  finish("a2", "2");
  await waitFor(() => requests.length === 3);
  assert.equal(lastUserText(requests[2]), "Three");
  assert.equal(chat.experimental_queuedMessages.length, 0);
});

test("queue: Edit removes the message, and sending it again puts it last", async () => {
  const { actions, read, requests } = setup();
  await actions.submit({ text: "Running" });
  await waitFor(() => requests.length === 1);
  await actions.submit({ text: "Two" });
  await actions.submit({ text: "Three" });
  const [two] = read().queued;
  await actions.editQueued(two.id);
  assert.deepEqual(
    read().queued.map(({ title }) => title),
    ["Three"],
  );
  await actions.submit({ text: "Two, edited" });
  assert.deepEqual(
    read().queued.map(({ title }) => title),
    ["Three", "Two, edited"],
  );
  await assert.rejects(actions.editQueued("missing"));
});

test("queue: Remove and Send now call the AI SDK", async () => {
  const { chat, actions, read, requests } = setup();
  await actions.submit({ text: "Running" });
  await waitFor(() => requests.length === 1);
  await actions.submit({ text: "Two" });
  await actions.submit({ text: "Three" });
  const calls = [];
  const sendNow = chat.experimental_sendQueuedMessageNow;
  chat.experimental_sendQueuedMessageNow = (id) => {
    calls.push(id);
    return sendNow(id);
  };
  const [two, three] = read().queued;
  await actions.removeQueued(two.id);
  assert.deepEqual(
    read().queued.map(({ title }) => title),
    ["Three"],
  );
  await actions.sendQueuedNow(three.id);
  assert.deepEqual(calls, [three.id]);
  // The AI SDK stops the turn and sends it next.
  await waitFor(() => requests.length === 2);
  assert.equal(lastUserText(requests[1]), "Three");
});

test("queue: Retry continues a failed turn before the queued messages go", async () => {
  const { chat, actions, read, push, requests, finish } = setup();
  await actions.submit({ text: "Weather?" });
  await waitFor(() => requests.length === 1);
  await actions.submit({ text: "Queued" });
  push(
    { type: "start", messageId: "m1" },
    { type: "steering-message", id: "s1", parts: [{ type: "text", text: "Texas." }] },
    { type: "error", errorText: "Rate limited" },
  );
  requests[0].controller.close();
  await waitFor(() => chat.status === "error");
  // An error pauses the AI SDK's queue.
  assert.equal(requests.length, 1);

  void actions.retry(read().messages.at(-1).id);
  await waitFor(() => requests.length === 2);
  assert.equal(requests[1].messages.at(-1).role, "assistant", "the continuation goes first");
  assert.deepEqual(
    read().queued.map(({ title }) => title),
    ["Queued"],
  );
  finish("m1", "Sunny.");
  await waitFor(() => requests.length === 3);
  assert.equal(lastUserText(requests[2]), "Queued");
});

test("queue: Retry that regenerates keeps the queued messages, which the AI SDK would clear", async () => {
  const { chat, actions, read, requests, finish } = setup();
  await actions.submit({ text: "Hi" });
  await waitFor(() => requests.length === 1);
  await actions.submit({ text: "Queued" });
  requests[0].controller.enqueue({ type: "error", errorText: "Rate limited" });
  requests[0].controller.close();
  await waitFor(() => chat.status === "error");

  void actions.retry(chat.messages.at(-1).id);
  await waitFor(() => requests.length === 2);
  assert.deepEqual(
    read().queued.map(({ title }) => title),
    ["Queued"],
  );
  finish("a1", "Hello.");
  await waitFor(() => requests.length === 3);
  assert.equal(lastUserText(requests[2]), "Queued");
});

test("queue: without it, submit settles when the turn ends, as before", async () => {
  const { chat, actions, requests, finish } = setup({ queue: false });
  let settled = false;
  const sent = actions.submit({ text: "Hi" }).then(() => {
    settled = true;
  });
  await waitFor(() => requests.length === 1);
  await tick();
  assert.equal(settled, false);
  finish("a1", "Hello.");
  await sent;
  assert.equal(chat.status, "ready");
});

test("steer: without `steer` it rejects, and a rejected steer shows nothing", async () => {
  const { actions, read, requests } = setup();
  await actions.submit({ text: "Hi" });
  await waitFor(() => requests.length === 1);
  await assert.rejects(actions.steer({ text: "Shorter." }));

  const failing = setup({ steer: async () => Promise.reject(new Error("409")) });
  await failing.actions.submit({ text: "Hi" });
  await waitFor(() => failing.requests.length === 1);
  await assert.rejects(failing.actions.steer({ text: "Shorter." }));
  assert.equal(failing.read().messages.length, 1);
  assert.equal(read().messages.length, 1);
});

test("steer: a sent steer reads as the person's turn, steering until the run reads it", async () => {
  const sent = [];
  const { chat, actions, read, push, requests, view } = setup({
    steer: async (text, { id }) => void sent.push({ text, id }),
  });
  let changes = 0;
  view.subscribe(() => changes++);
  await actions.submit({ text: "Weather in Paris?" });
  await waitFor(() => requests.length === 1);
  push({ type: "start", messageId: "m1" }, { type: "text-start", id: "t1" });
  push({ type: "text-delta", id: "t1", delta: "Checking Paris, France." }, { type: "text-end", id: "t1" });
  await waitFor(() => chat.messages.length === 2);

  await actions.steer({ text: "Use Paris, Texas instead." });
  assert.equal(sent.length, 1);
  assert.equal(changes, 1);
  const { id } = sent[0];
  const pending = read().messages;
  assert.deepEqual(
    pending.map((message) => [message.id, message.role, message.delivery]),
    [
      [chat.messages[0].id, "user", undefined],
      ["m1", "assistant", undefined],
      [`m1:steer:${id}`, "user", "steering"],
    ],
  );
  assert.equal(textOf(pending[2]), "Use Paris, Texas instead.");

  push({ type: "steering-message", id, parts: [{ type: "text", text: "Use Paris, Texas instead." }] });
  await waitFor(() => chat.messages[1].parts.some((part) => part.type === "steering-message"));
  const delivered = read().messages;
  assert.equal(delivered[2].id, `m1:steer:${id}`, "the row keeps its key once the part arrives");
  assert.equal(delivered[2].delivery, undefined);
});

test("steer: a turn that ends before reading it leaves it not sent, and Retry sends it as a message", async () => {
  const sent = [];
  const { chat, actions, read, requests, finish } = setup({
    steer: async (text, { id }) => void sent.push({ text, id }),
  });
  await actions.submit({ text: "Hi" });
  await waitFor(() => requests.length === 1);
  await actions.steer({ text: "Shorter." });
  assert.equal(read().messages.at(-1).delivery, "steering");
  finish("a1", "Hello.");
  await waitFor(() => chat.status === "ready");
  const row = read().messages.at(-1);
  assert.equal(row.delivery, "not-sent");
  assert.equal(textOf(row), "Shorter.");

  await actions.resend(row.id);
  await waitFor(() => requests.length === 2);
  assert.equal(lastUserText(requests[1]), "Shorter.");
  assert.equal(
    read().messages.some((message) => message.delivery),
    false,
  );
});

test("steer: an outcome the server reports is shown as it says", async () => {
  const outcomes = [{ type: "not-delivered", reason: "stop-condition" }, { type: "delivered" }];
  const { actions, read, requests } = setup({ steer: async () => outcomes.shift() });
  await actions.submit({ text: "Hi" });
  await waitFor(() => requests.length === 1);
  await actions.steer({ text: "First." });
  await actions.steer({ text: "Second." });
  assert.deepEqual(
    read()
      .messages.slice(1)
      .map((message) => [textOf(message), message.delivery]),
    [
      ["First.", "not-sent"],
      ["Second.", undefined],
    ],
  );
});

test("Stop and send: with the queue, the draft goes next, before what's queued", async () => {
  const { actions, requests } = setup({ steer: async () => {} });
  await actions.submit({ text: "Running" });
  await waitFor(() => requests.length === 1);
  await actions.submit({ text: "Queued" });
  await actions.stopAndSend({ text: "Now" });
  await waitFor(() => requests.length === 2);
  assert.equal(lastUserText(requests[1]), "Now");
});

test("queue: a message with a file keeps its place before a text sent after it", async () => {
  // Node has no FileReader; this one reads a moment later, as a browser's does.
  globalThis.FileReader ??= class {
    readAsDataURL(file) {
      setImmediate(() => {
        this.result = `data:${file.type};base64,`;
        this.onload();
      });
    }
  };
  const { actions, read, requests } = setup();
  await actions.submit({ text: "Running" });
  await waitFor(() => requests.length === 1);
  const photo = new File(["x"], "photo.png", { type: "image/png" });
  await actions.submit({ text: "Photo", attachments: [{ file: photo }] });
  await actions.submit({ text: "After" });
  assert.deepEqual(
    read().queued.map(({ title }) => title),
    ["Photo", "After"],
  );
});

test("steer: a steer the queue's next turn starts past wasn't sent", async () => {
  const { chat, actions, read, requests, finish } = setup({ steer: async () => {} });
  await actions.submit({ text: "Hi" });
  await waitFor(() => requests.length === 1);
  await actions.submit({ text: "Next" });
  await actions.steer({ text: "Shorter." });
  finish("a1", "Hello.");
  await waitFor(() => requests.length === 2);
  assert.equal(chat.status === "submitted" || chat.status === "streaming", true);
  const row = read().messages.find((message) => textOf(message) === "Shorter.");
  assert.equal(row.delivery, "not-sent");
});

test("steer: a steer sent before the answer starts keeps its row once its part arrives", async () => {
  const sent = [];
  const { chat, actions, read, push, requests } = setup({
    steer: async (_text, { id }) => void sent.push(id),
  });
  await actions.submit({ text: "Hi" });
  await waitFor(() => requests.length === 1);
  await actions.steer({ text: "Shorter." });
  const before = read().messages.at(-1);
  push(
    { type: "start", messageId: "m1" },
    { type: "steering-message", id: sent[0], parts: [{ type: "text", text: "Shorter." }] },
  );
  await waitFor(() => chat.messages.length === 2);
  const after = read().messages.find((message) => textOf(message) === "Shorter.");
  assert.equal(after.id, before.id);
  assert.equal(after.delivery, undefined);
});

// A `HarnessAgent` streams no part for a steer: its route answers once the runtime has it, which reads it at its next
// model request, or never when the answer was already the last one.
const accepted = async () => ({ type: "accepted" });

test("steer: one the run reads at its next model step shows where it read it, without a part of its own", async () => {
  const { chat, actions, read, push, requests } = setup({ steer: accepted });
  await actions.submit({ text: "Fix the test" });
  await waitFor(() => requests.length === 1);
  push({ type: "start", messageId: "m1" }, { type: "start-step" }, { type: "text-start", id: "t1" });
  push({ type: "text-delta", id: "t1", delta: "Reading the test." }, { type: "text-end", id: "t1" });
  push({ type: "finish-step" });
  await waitFor(() => textOf(chat.messages.at(-1)) === "Reading the test.");
  await actions.steer({ text: "Keep it short." });
  assert.equal(read().messages.at(-1).delivery, "steering");

  push(
    { type: "start-step" },
    { type: "text-start", id: "t2" },
    { type: "text-delta", id: "t2", delta: "Done." },
  );
  await waitFor(() => textOf(chat.messages.at(-1)).endsWith("Done."));
  const rows = () => read().messages.map((message) => [message.role, textOf(message), message.delivery]);
  const expected = [
    ["user", "Fix the test", undefined],
    ["assistant", "Reading the test.", undefined],
    ["user", "Keep it short.", undefined],
    ["assistant", "Done.", undefined],
  ];
  assert.deepEqual(rows(), expected);
  push({ type: "text-end", id: "t2" }, { type: "finish-step" }, { type: "finish" });
  requests[0].controller.close();
  await waitFor(() => chat.status === "ready");
  assert.deepEqual(rows(), expected, 'a steer the run read isn\'t "Not sent" once the turn ends');
});

test('steer: one sent during the final answer, which no model step reads, ends "Not sent"', async () => {
  const { chat, actions, read, push, requests } = setup({ steer: accepted });
  await actions.submit({ text: "Explain every file" });
  await waitFor(() => requests.length === 1);
  push({ type: "start", messageId: "m1" }, { type: "start-step" }, { type: "text-start", id: "t1" });
  push({ type: "text-delta", id: "t1", delta: "Every file:" });
  await waitFor(() => textOf(chat.messages.at(-1)) === "Every file:");
  await actions.steer({ text: "Keep it short." });
  push({ type: "text-end", id: "t1" }, { type: "finish-step" }, { type: "finish" });
  requests[0].controller.close();
  await waitFor(() => chat.status === "ready");
  const row = read().messages.at(-1);
  assert.deepEqual([textOf(row), row.delivery], ["Keep it short.", "not-sent"]);
});

test("steer: a turn paused on an approval hasn't ended, so a steer waits for its next step", async () => {
  const { chat, actions, read, push, requests } = setup({ steer: accepted });
  await actions.submit({ text: "Run the tests" });
  await waitFor(() => requests.length === 1);
  push(
    { type: "start", messageId: "m1" },
    { type: "start-step" },
    { type: "tool-input-available", toolCallId: "c1", toolName: "run_tests", input: {} },
    { type: "tool-approval-request", approvalId: "a1", toolCallId: "c1" },
  );
  await waitFor(() => chat.messages.at(-1).parts.some((part) => part.state === "approval-requested"));
  await actions.steer({ text: "Only the cart tests." });
  push({ type: "finish-step" }, { type: "finish" });
  requests[0].controller.close();
  await waitFor(() => chat.status === "ready");
  assert.equal(read().messages.at(-1).delivery, "steering");
});

test("steer: one the run takes once it's paused on an approval keeps waiting for its next step", async () => {
  let resolve;
  const { chat, actions, read, push, requests } = setup({
    steer: () => new Promise((done) => (resolve = () => done({ type: "accepted" }))),
  });
  await actions.submit({ text: "Run the tests" });
  await waitFor(() => requests.length === 1);
  push({ type: "start", messageId: "m1" }, { type: "start-step" });
  const sent = actions.steer({ text: "Only the cart tests." });
  push(
    { type: "tool-input-available", toolCallId: "c1", toolName: "run_tests", input: {} },
    { type: "tool-approval-request", approvalId: "a1", toolCallId: "c1" },
    { type: "finish-step" },
    { type: "finish" },
  );
  requests[0].controller.close();
  await waitFor(() => chat.status === "ready");
  resolve();
  await sent;
  assert.equal(read().messages.at(-1).delivery, "steering");
});

test("steer: a model step that started before the run had the steer didn't read it", async () => {
  let resolve;
  const { chat, actions, read, push, requests } = setup({
    steer: () => new Promise((done) => (resolve = () => done({ type: "accepted" }))),
  });
  await actions.submit({ text: "Fix" });
  await waitFor(() => requests.length === 1);
  push({ type: "start", messageId: "m1" }, { type: "start-step" }, { type: "text-start", id: "t1" });
  push(
    { type: "text-delta", id: "t1", delta: "A." },
    { type: "text-end", id: "t1" },
    { type: "finish-step" },
  );
  await waitFor(() => textOf(chat.messages.at(-1)) === "A.");
  const sent = actions.steer({ text: "Short." });
  push(
    { type: "start-step" },
    { type: "text-start", id: "t2" },
    { type: "text-delta", id: "t2", delta: "Final." },
  );
  await waitFor(() => textOf(chat.messages.at(-1)).endsWith("Final."));
  resolve();
  await sent;
  push({ type: "text-end", id: "t2" }, { type: "finish-step" }, { type: "finish" });
  requests[0].controller.close();
  await waitFor(() => chat.status === "ready");
  const row = read().messages.at(-1);
  assert.deepEqual([textOf(row), row.delivery], ["Short.", "not-sent"]);
});

test("a stopped tool call doesn't leave the turn waiting on the person", async () => {
  const { chat, view, actions, push, requests } = setup();
  await actions.submit({ text: "Run the tests" });
  await waitFor(() => requests.length === 1);
  push(
    { type: "start", messageId: "m1" },
    { type: "start-step" },
    { type: "tool-input-available", toolCallId: "c1", toolName: "run_tests", input: {} },
  );
  await waitFor(() => chat.messages.at(-1)?.parts.some((part) => part.state === "input-available"));
  await actions.stop();
  assert.equal(chat.status, "ready");
  assert.equal(view.waiting(chat), false);
});

const tick = () => new Promise((resolve) => setImmediate(resolve));

async function waitFor(check) {
  for (let turn = 0; turn < 1000 && !check(); turn++) await tick();
  assert.ok(check(), "condition never held");
}
