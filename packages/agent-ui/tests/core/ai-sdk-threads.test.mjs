import assert from "node:assert/strict";
import { test } from "node:test";
import { createChatThreads } from "@kind-ui/agent-ui/adapters/ai-sdk/threads";
import { FixtureChat } from "../fixtures/shared/ai-sdk.ts";

const text = (id, role, body) => ({ id, role, parts: [{ type: "text", text: body, state: "done" }] });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

// A transport whose every request streams what the test pushes, per chat.
function streams() {
  const open = new Map();
  return {
    transport: {
      sendMessages: async ({ chatId }) =>
        new ReadableStream({
          start(controller) {
            open.set(chatId, controller);
          },
        }),
      reconnectToStream: async () => null,
    },
    push: (chatId, ...chunks) => {
      for (const chunk of chunks) open.get(chatId).enqueue(chunk);
    },
    close: (chatId) => open.get(chatId).close(),
  };
}

const STORED = [
  { id: "a", title: "Fix sign in", updatedAt: "2026-12-05T10:00:00.000Z" },
  { id: "b", title: "Plan the launch", updatedAt: "2026-12-04T10:00:00.000Z" },
];
const MESSAGES = { a: [text("a0", "user", "Fix sign in.")], b: [text("b0", "user", "Plan the launch.")] };

function setup(store = {}) {
  const wire = streams();
  const loads = [];
  const lists = [];
  const watchers = new Map();
  const made = [];
  const threads = createChatThreads(
    {
      store: {
        list: async () => {
          lists.push(1);
          return STORED;
        },
        load: async (id) => {
          loads.push(id);
          return structuredClone(MESSAGES[id] ?? []);
        },
        ...store,
      },
      chat: ({ id, messages }) => {
        const chat = new FixtureChat({
          id,
          messages,
          transport: wire.transport,
          onWrite: () => watchers.get(id)?.(),
        });
        made.push(chat);
        return chat;
      },
      newId: (() => {
        let next = 0;
        return () => `new-${next++}`;
      })(),
      now: () => Date.UTC(2026, 11, 5, 12),
    },
    (chat, changed) => {
      watchers.set(chat.id, changed);
      return () => watchers.delete(chat.id);
    },
  );
  threads.subscribe(() => {});
  return { threads, wire, loads, lists, made };
}

const row = (threads, id) => threads.get().threads.find((thread) => thread.id === id);

test("the store's list fills the rows, and a new thread starts open", async () => {
  const { threads } = setup();
  assert.equal(threads.get().status, "loading");
  assert.equal(threads.get().value, "new-0");
  await settle();
  const state = threads.get();
  assert.equal(state.status, "idle");
  assert.deepEqual(
    state.threads.map((thread) => thread.title),
    ["Fix sign in", "Plan the launch"],
  );
  // An empty new thread has no row until it has a message.
  assert.equal(row(threads, "new-0"), undefined);
});

test("opening a thread loads its messages into a chat of its own", async () => {
  const { threads, loads } = setup();
  await settle();
  const before = threads.get().chat;
  const opening = threads.open("a");
  assert.equal(threads.get().value, "a");
  assert.equal(threads.get().loading, true);
  // While its messages load, the chat shown before stays.
  assert.equal(threads.get().chat, before);
  await opening;
  const { chat, loading } = threads.get();
  assert.equal(loading, false);
  assert.equal(chat.id, "a");
  assert.deepEqual(
    chat.messages.map((message) => message.id),
    ["a0"],
  );
  // Opening it again reuses its chat.
  await threads.open("b");
  await threads.open("a");
  assert.equal(threads.get().chat, chat);
  assert.deepEqual(loads, ["a", "b"]);
});

test("a slower load never replaces the thread opened after it", async () => {
  const slow = deferred();
  const { threads } = setup({ load: (id) => (id === "a" ? slow.promise : Promise.resolve(MESSAGES[id])) });
  await settle();
  const first = threads.open("a");
  await threads.open("b");
  slow.resolve(MESSAGES.a);
  await first;
  assert.equal(threads.get().value, "b");
  assert.equal(threads.get().chat.id, "b");
});

test("a run in a thread left behind keeps streaming, and its row says it needs you", async () => {
  const { threads, wire, lists } = setup();
  await settle();
  await threads.open("a");
  const chat = threads.get().chat;
  const sending = chat.sendMessage({ text: "Delete the old branch." });
  await settle();
  assert.equal(row(threads, "a").status, "running");

  await threads.open("b");
  wire.push(
    "a",
    { type: "start", messageId: "a1" },
    { type: "start-step" },
    { type: "tool-input-available", toolCallId: "c1", toolName: "delete_branch", input: { name: "old" } },
    { type: "tool-approval-request", approvalId: "p1", toolCallId: "c1" },
    { type: "finish-step" },
    { type: "finish" },
  );
  wire.close("a");
  await sending;
  await settle();
  const waiting = row(threads, "a");
  assert.equal(waiting.status, "awaiting-approval");
  assert.equal(waiting.waitingSince, "2026-12-05T12:00:00.000Z");
  assert.equal(waiting.summary, "`delete_branch`");
  assert.equal(waiting.unread, true);
  // The run ending lists the threads again, so a title the server wrote shows.
  assert.equal(lists.length, 2);

  // Back in the thread, its chat is the one that ran, and it's read.
  await threads.open("a");
  assert.equal(threads.get().chat, chat);
  assert.equal(row(threads, "a").unread, undefined);
  assert.equal(chat.messages.at(-1).parts.at(-1).state, "approval-requested");
});

test("a chunk keeps every row's object", async () => {
  const { threads, wire } = setup();
  await settle();
  await threads.open("a");
  const sending = threads.get().chat.sendMessage({ text: "Go." });
  await settle();
  wire.push("a", { type: "start", messageId: "a1" }, { type: "text-start", id: "t" });
  await settle();
  const rows = threads.get().threads;
  wire.push("a", { type: "text-delta", id: "t", delta: "Working" });
  await settle();
  wire.push("a", { type: "text-delta", id: "t", delta: " on it" });
  await settle();
  assert.equal(threads.get().threads, rows);
  wire.push("a", { type: "text-end", id: "t" }, { type: "finish" });
  wire.close("a");
  await sending;
  await settle();
  assert.equal(row(threads, "a").status, "complete");
  assert.equal(row(threads, "b"), rows[1]);
});

test("a new thread shows once it has a message, titled by it", async () => {
  const { threads, wire } = setup();
  await settle();
  const sending = threads.get().chat.sendMessage({ text: "Write the changelog." });
  await settle();
  const fresh = threads.get().threads[0];
  assert.equal(fresh.id, "new-0");
  assert.equal(fresh.title, "Write the changelog.");
  assert.equal(fresh.updatedAt, "2026-12-05T12:00:00.000Z");
  wire.push("new-0", { type: "finish" });
  wire.close("new-0");
  await sending;
  // An empty new thread is opened again rather than adding another.
  threads.create();
  const empty = threads.get().value;
  threads.create();
  assert.equal(threads.get().value, empty);
});

test("rename and remove are offered only when the store has them", async () => {
  const { threads } = setup();
  assert.equal(threads.rename, undefined);
  assert.equal(threads.remove, undefined);
  assert.equal(threads.search, undefined);
});

test("rename and remove go through the store", async () => {
  const calls = [];
  const { threads } = setup({
    rename: async (id, title) => calls.push(["rename", id, title]),
    remove: async (id) => calls.push(["remove", id]),
  });
  await settle();
  await threads.open("a");
  await threads.rename("a", "Sign in redirect");
  assert.equal(row(threads, "a").title, "Sign in redirect");
  await threads.remove("a");
  assert.equal(row(threads, "a"), undefined);
  // Removing the open thread opens a new one.
  assert.match(threads.get().value, /^new-/);
  assert.deepEqual(calls, [
    ["rename", "a", "Sign in redirect"],
    ["remove", "a"],
  ]);
});

test("a failed rename or remove rejects and changes nothing", async () => {
  const { threads } = setup({
    rename: async () => {
      throw new Error("Offline");
    },
    remove: async () => {
      throw new Error("Offline");
    },
  });
  await settle();
  await assert.rejects(threads.rename("a", "New"), /Offline/);
  await assert.rejects(threads.remove("a"), /Offline/);
  assert.equal(row(threads, "a").title, "Fix sign in");
});

test("search backs Thread Search, dropping answers to an older query", async () => {
  const answers = new Map();
  const { threads } = setup({
    search: (query) => {
      const answer = deferred();
      answers.set(query, answer);
      return answer.promise;
    },
  });
  await settle();
  threads.search("sign");
  assert.equal(threads.get().searchStatus, "loading");
  threads.search("plan");
  answers.get("plan").resolve([{ ...STORED[1], snippet: "Plan the launch." }]);
  await settle();
  answers.get("sign").resolve([STORED[0]]);
  await settle();
  const { query, results, searchStatus } = threads.get();
  assert.equal(query, "plan");
  assert.equal(searchStatus, "idle");
  assert.deepEqual(
    results.map((thread) => [thread.id, thread.snippet]),
    [["b", "Plan the launch."]],
  );
  threads.search("");
  assert.deepEqual(threads.get().results, []);
});

test("a load that fails says why and keeps the chat shown", async () => {
  const { threads } = setup({
    load: async () => {
      throw new Error("Not found");
    },
  });
  await settle();
  const before = threads.get().chat;
  await threads.open("a");
  assert.equal(threads.get().error?.message, "Not found");
  assert.equal(threads.get().loading, false);
  assert.equal(threads.get().chat, before);
});

test("a load that lands after a remove or destroy makes no chat", async () => {
  const loads = [];
  const { threads, made } = setup({
    load: () => {
      const load = deferred();
      loads.push(load);
      return load.promise;
    },
    remove: async () => {},
  });
  await settle();
  const removed = threads.open("a");
  await threads.remove("a");
  loads[0].resolve(MESSAGES.a);
  await removed;
  const destroyed = threads.open("b");
  threads.destroy();
  loads[1].resolve(MESSAGES.b);
  await destroyed;
  // Removing the open thread went back to the empty new one, so only it has a chat.
  assert.deepEqual(
    made.map((chat) => chat.id),
    ["new-0"],
  );
});

test("a new thread renamed before the store lists it shows its new title", async () => {
  const { threads, wire } = setup({ rename: async () => {} });
  await settle();
  const sending = threads.get().chat.sendMessage({ text: "hi" });
  await settle();
  await threads.rename("new-0", "Greeting");
  assert.equal(row(threads, "new-0").title, "Greeting");
  wire.push("new-0", { type: "finish" });
  wire.close("new-0");
  await sending;
});

const subscribed = (threads) => {
  threads.subscribe(() => {});
  return threads;
};

test("a watch may report at once", () => {
  assert.doesNotThrow(() =>
    subscribed(
      createChatThreads(
        {
          store: { list: async () => [], load: async () => [] },
          chat: ({ id }) => ({ id, messages: [], status: "ready", stop() {} }),
        },
        (_chat, changed) => {
          changed();
          return () => {};
        },
      ),
    ),
  );
});

test("destroy ends a refresh waiting to run again", async () => {
  let lists = 0;
  const first = deferred();
  const { threads } = setup({
    list: () => {
      lists++;
      return lists === 1 ? first.promise : Promise.resolve(STORED);
    },
  });
  await settle();
  void threads.refresh();
  threads.destroy();
  first.resolve(STORED);
  await settle();
  assert.equal(lists, 1);
});

test("the store is read and chats watched only while something listens", async () => {
  let lists = 0;
  const watching = new Set();
  const threads = createChatThreads(
    {
      store: {
        list: async () => {
          lists++;
          return STORED;
        },
        load: async () => [],
      },
      chat: ({ id, messages }) => new FixtureChat({ id, messages }),
      newId: () => "fresh",
    },
    (chat) => {
      watching.add(chat.id);
      return () => watching.delete(chat.id);
    },
  );
  await settle();
  assert.equal(lists, 0);
  assert.equal(watching.size, 0);
  const stop = threads.subscribe(() => {});
  await settle();
  assert.equal(lists, 1);
  assert.deepEqual([...watching], ["fresh"]);
  stop();
  assert.equal(watching.size, 0);
});

test("an open thread's row carries its chat's tokens and cost, as a turn streams them", async () => {
  const run = (input, output, cost) => ({ usage: { inputTokens: input, outputTokens: output }, cost });
  const answered = {
    ...text("a1", "assistant", "Fixed."),
    metadata: { runs: { r1: run(1000, 100, 0.01) } },
  };
  const { threads, wire } = setup({
    load: async (id) => (id === "a" ? [...MESSAGES.a, answered] : MESSAGES[id]),
  });
  await settle();
  await threads.open("a");
  await settle();
  assert.deepEqual(row(threads, "a").usage, { input: 1000, output: 100 });
  assert.equal(row(threads, "a").cost, 0.01);
  // A thread whose chat isn't open has none.
  assert.equal(row(threads, "b").usage, undefined);

  const sending = threads.get().chat.sendMessage({ text: "And the tests?" });
  await settle();
  wire.push(
    "a",
    { type: "start", messageId: "a3", messageMetadata: { runs: { r2: run(2000, 50, 0.02) } } },
    { type: "finish" },
  );
  wire.close("a");
  await sending;
  await settle();
  assert.deepEqual(row(threads, "a").usage, { input: 3000, output: 150 });
  assert.ok(Math.abs(row(threads, "a").cost - 0.03) < 1e-12);
});
