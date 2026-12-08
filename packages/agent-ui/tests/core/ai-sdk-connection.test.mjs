import assert from "node:assert/strict";
import { test } from "node:test";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { createChatView } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { createChatConnection } from "@kind-ui/agent-ui/adapters/ai-sdk/connection";
import { DefaultChatTransport } from "ai";
import { FixtureChat } from "../fixtures/shared/ai-sdk.ts";
import { answerChunks, finishChunks, scriptedServer } from "../fixtures/shared/stream-server.ts";

// Turns of the event loop, not time: until the transport and the chat have read what the server sent.
async function until(ready, what) {
  for (let turn = 0; turn < 200; turn++) {
    if (ready()) return;
    await new Promise(setImmediate);
  }
  assert.fail(`never ${what}`);
}

function setup({ workflow = true, stop, messages, maxConsecutiveErrors } = {}) {
  const server = scriptedServer({ holdResumes: true });
  const connection = createChatConnection({ fetch: server.fetch, stop });
  const transport = workflow
    ? new WorkflowChatTransport({ api: "/api/chat", fetch: connection.fetch, maxConsecutiveErrors })
    : new DefaultChatTransport({ api: "/api/chat", fetch: connection.fetch });
  const chat = new FixtureChat({ id: "chat-1", transport, messages });
  const view = createChatView({ connection });
  let changes = 0;
  view.subscribe(() => changes++);
  const states = [];
  connection.subscribe(() => {
    const { state, resuming } = connection.read(chat);
    states.push(resuming ? "resuming" : state);
  });
  return {
    server,
    connection,
    chat,
    view,
    states,
    changes: () => changes,
    state: () => view.read(chat).connection,
    actions: view.actions(chat),
    words: () => chat.messages.at(-1)?.parts.find((part) => part.type === "text")?.text,
  };
}

// Silences the transports' own logging of the drops these tests make.
const quiet = (t) => t.mock.method(console, "error", () => {});

test("a stream that ends without finish reads reconnecting, then resumes into the same message", async (t) => {
  quiet(t);
  const { server, chat, states, state, view, changes, words } = setup();
  const sent = chat.sendMessage({ text: "Deploy it" });
  await until(() => server.streams.length === 1, "sent");
  server.streams[0].push(...answerChunks("answer-1", "Deploying"));
  await until(() => words() === "Deploying", "streamed");
  assert.deepEqual(state(), { state: "online", resuming: false });

  // The function timed out: the stream ends without `finish`, and the transport reconnects.
  server.streams[0].end();
  await until(() => server.streams.length === 2, "reconnected");
  assert.equal(server.streams[1].request.method, "GET");
  assert.equal(server.streams[1].request.url, "/api/chat/run-1/stream?startIndex=4");
  view.read(chat);
  assert.deepEqual(state(), { state: "reconnecting", resuming: false });
  assert.equal(chat.status, "streaming");
  assert.ok(changes() > 0, "the view hears the connection");

  server.streams[1].answer();
  server.streams[1].push({ type: "text-delta", id: "t1", delta: " to staging" }, ...finishChunks());
  server.streams[1].end();
  await sent;
  assert.deepEqual(state(), { state: "online", resuming: false });
  assert.deepEqual(states, ["reconnecting", "resuming", "online"]);
  assert.equal(chat.messages.length, 2);
  assert.equal(chat.messages[1].id, "answer-1");
  assert.equal(words(), "Deploying to staging");
});

test("reconnects that run out read offline, and Retry resumes rather than regenerating", async (t) => {
  quiet(t);
  const { server, chat, state, actions } = setup({ maxConsecutiveErrors: 2 });
  const sent = chat.sendMessage({ text: "Deploy it" });
  await until(() => server.streams.length === 1, "sent");
  server.streams[0].push(...answerChunks("answer-1", "Deploying"));
  server.streams[0].end();
  // Each reconnect answers with nothing, which the transport counts as an error.
  for (const at of [1, 2]) {
    await until(() => server.streams.length === at + 1, `reconnect ${at}`);
    assert.deepEqual(state(), { state: "reconnecting", resuming: false });
    server.streams[at].answer();
    server.streams[at].end();
  }
  await sent;
  assert.equal(chat.status, "error");
  assert.deepEqual(state(), { state: "offline", resuming: false });
  assert.equal(chat.messages[1].parts.find((part) => part.type === "text").text, "Deploying");

  const retried = actions.retry("answer-1");
  await until(() => server.streams.length === 4, "resumed");
  assert.equal(server.streams[3].request.method, "GET", "Retry resumes the stream");
  assert.deepEqual(state(), { state: "reconnecting", resuming: false });
  // Without the run's id the transport asks by chat, from the start: the run replays into the same message.
  assert.equal(server.streams[3].request.url, "/api/chat/chat-1/stream?startIndex=0");
  server.streams[3].answer();
  server.streams[3].push(...answerChunks("answer-1", "Deploying now"), ...finishChunks());
  server.streams[3].end();
  await retried;
  await until(() => chat.status === "ready", "finished");
  assert.deepEqual(state(), { state: "online", resuming: false });
  assert.equal(chat.messages.length, 2);
  assert.equal(chat.messages[1].parts.find((part) => part.type === "text").text, "Deploying now");
  assert.ok(
    !server.requests.slice(1).some((request) => request.method === "POST"),
    "nothing was asked again",
  );
});

test("Stop sends the partial answer to the stop endpoint, then stops the chat", async () => {
  const told = [];
  const { server, chat, actions, view } = setup({
    stop: (request) => {
      told.push({ ...request, status: chat.status, text: request.message?.parts.at(-1)?.text });
    },
  });
  void chat.sendMessage({ text: "Deploy it" });
  await until(() => server.streams.length === 1, "sent");
  server.streams[0].push(...answerChunks("answer-1", "Deploying"));
  await until(() => chat.messages[1]?.parts.at(-1)?.text === "Deploying", "streamed");

  await actions.stop();
  assert.equal(told.length, 1);
  assert.equal(told[0].chatId, "chat-1");
  assert.equal(told[0].message.id, "answer-1");
  assert.equal(told[0].text, "Deploying");
  assert.equal(told[0].status, "streaming", "the endpoint hears first");
  assert.equal(chat.status, "ready");
  assert.equal(view.read(chat).messages.at(-1).status, "aborted");
});

test("after a person's Stop, nothing reconnects until the next send", async (t) => {
  quiet(t);
  const { server, chat, actions, state, states } = setup({ workflow: false });
  void chat.sendMessage({ text: "Deploy it" });
  await until(() => server.streams.length === 1, "sent");
  server.streams[0].push(...answerChunks("answer-1", "Deploying"));
  await until(() => chat.status === "streaming", "streamed");
  await actions.stop();

  // The tab comes back, or the host resumes: the stream isn't asked for.
  await chat.resumeStream();
  assert.equal(server.requests.length, 1);
  assert.equal(chat.status, "ready");
  assert.deepEqual(state(), { state: "online", resuming: false });
  assert.deepEqual(states, []);

  const next = chat.sendMessage({ text: "Try again" });
  await until(() => server.streams.length === 2, "sent again");
  server.streams[1].push(...answerChunks("answer-2", "Done"), ...finishChunks());
  server.streams[1].end();
  await next;
  void chat.resumeStream();
  await until(() => server.requests.length === 3, "resumed");
  assert.equal(server.requests[2].method, "GET");
});

test("a dropped resumable stream reads offline, and Retry resumes it", async (t) => {
  quiet(t);
  const { server, chat, state, connection, words } = setup({ workflow: false });
  const sent = chat.sendMessage({ text: "Deploy it" });
  await until(() => server.streams.length === 1, "sent");
  server.streams[0].push(...answerChunks("answer-1", "Deploying"));
  await until(() => words() === "Deploying", "streamed");
  server.streams[0].fail();
  await sent;
  assert.equal(chat.status, "error");
  assert.deepEqual(state(), { state: "offline", resuming: false });

  const resumed = connection.reconnect(chat);
  await until(() => server.streams.length === 2, "resumed");
  assert.equal(server.streams[1].request.url, "/api/chat/chat-1/stream");
  assert.deepEqual(state(), { state: "reconnecting", resuming: false });
  server.streams[1].answer();
  // A replay from the start, as the resumable-stream recipe sends.
  server.streams[1].push(...answerChunks("answer-1", "Deploying to staging"), ...finishChunks());
  server.streams[1].end();
  await resumed;
  assert.deepEqual(state(), { state: "online", resuming: false });
  assert.equal(chat.messages.length, 2);
  assert.equal(words(), "Deploying to staging");
});

test("a reload resumes into the same message, quietly when there's nothing to resume", async () => {
  const user = { id: "u1", role: "user", parts: [{ type: "text", text: "Deploy it" }] };
  const quietly = setup({ workflow: false, messages: [user] });
  quietly.server.reply(
    (request) => request.method === "GET",
    () => new Response(null, { status: 204 }),
  );
  await quietly.chat.resumeStream();
  assert.deepEqual(quietly.states, [], "a reload with no active stream shows nothing");

  const { server, chat, state, states, words } = setup({ workflow: false, messages: [user] });
  const resumed = chat.resumeStream();
  await until(() => server.streams.length === 1, "asked");
  assert.deepEqual(state(), { state: "online", resuming: false }, "a reload isn't a reconnect");
  server.streams[0].answer();
  await until(() => states.length === 1, "answered");
  assert.deepEqual(state(), { state: "online", resuming: true });
  server.streams[0].push(...answerChunks("answer-1", "Deploying"), ...finishChunks());
  server.streams[0].end();
  await resumed;
  assert.deepEqual(states, ["resuming", "online"]);
  assert.equal(chat.messages.length, 2);
  assert.equal(chat.messages[1].id, "answer-1");
  assert.equal(words(), "Deploying");
});

test("Stop and send, and editing while a turn runs, stop through the stop endpoint too", async (t) => {
  quiet(t);
  const told = [];
  const { server, chat, actions } = setup({ workflow: false, stop: (request) => told.push(request.chatId) });
  void chat.sendMessage({ text: "Deploy it" });
  await until(() => server.streams.length === 1, "sent");
  server.streams[0].push(...answerChunks("answer-1", "Deploying"));
  await until(() => chat.status === "streaming", "streamed");
  await actions.stopAndSend({ text: "No, stop" });
  assert.deepEqual(told, ["chat-1"]);

  await until(() => server.streams.length === 2, "sent again");
  server.streams[1].push(...answerChunks("answer-2", "Stopping"));
  await until(() => chat.status === "streaming", "streamed again");
  const user = chat.messages.find((message) => message.role === "user");
  void actions.edit(user.id, "Deploy to staging");
  await until(() => told.length === 2, "edited");
  assert.deepEqual(told, ["chat-1", "chat-1"]);
});

test("a resume stopped before its first bytes doesn't stay resuming", async () => {
  const user = { id: "u1", role: "user", parts: [{ type: "text", text: "Deploy it" }] };
  const { server, chat, state } = setup({ workflow: false, messages: [user] });
  void chat.resumeStream();
  await until(() => server.streams.length === 1, "asked");
  server.streams[0].answer();
  await until(() => state().resuming, "answered");
  await chat.stop();
  await until(() => !state().resuming, "settled");
  assert.deepEqual(state(), { state: "online", resuming: false });
});

test("a body the chat stops reading mid-read isn't a dropped stream", async () => {
  let push;
  const body = new ReadableStream({ start: (controller) => (push = controller) });
  const connection = createChatConnection({ fetch: async () => new Response(body) });
  const response = await connection.fetch("/api/chat", { method: "POST", body: "{}" });
  const reader = response.body.getReader();
  push.enqueue(new TextEncoder().encode("data: {}\n\n"));
  await reader.read();
  // The chat read an error chunk and cancels while the next read waits on the server.
  const pending = reader.read();
  await new Promise(setImmediate);
  await reader.cancel(new Error("provider codex needs a model"));
  await pending;
  await new Promise(setImmediate);
  assert.deepEqual(connection.read({ status: "error" }), { state: "online", resuming: false });
});
