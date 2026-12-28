import assert from "node:assert/strict";
import { test } from "node:test";
import { createChatView } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { createChatBranches } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
import { createMockAgent, FixtureChat } from "../fixtures/shared/ai-sdk.ts";

const message = (id, role = id.startsWith("u") ? "user" : "assistant", text = id) => ({
  id,
  role,
  parts: [{ type: "text", text, state: "done" }],
});
const messages = (...ids) => ids.map((id) => message(id));
const ids = (state) => state.messages.map((each) => each.id);
const nodes = (branches) => Object.fromEntries(branches.snapshot().nodes.map((node) => [node.id, node]));

test("branches: equal ids keep their objects", () => {
  const branches = createChatBranches();
  const chat = messages("u1", "a1", "u2", "a2");
  const first = branches.record(chat);
  const more = message("a2", "assistant", "a2 more");
  const second = branches.record([...chat.slice(0, 3), more]);

  assert.deepEqual(ids(second), ["u1", "a1", "u2", "a2"]);
  for (const index of [0, 1, 2]) assert.equal(second.messages[index], first.messages[index]);
  assert.equal(second.messages[3], more);
  assert.equal(branches.record([...chat.slice(0, 3), more]), second);
});

test("branches: a differing id makes a sibling branch and keeps the old rest", () => {
  const branches = createChatBranches();
  branches.record(messages("u1", "a1", "u2", "a2"));
  const state = branches.record(messages("u1", "a1", "u3", "a3"));

  assert.deepEqual(ids(state), ["u1", "a1", "u3", "a3"]);
  assert.deepEqual(state.branches, { u3: { index: 1, count: 2, key: "u2" } });
  assert.equal(nodes(branches).u2.parentId, "a1");
  assert.equal(nodes(branches).a2.parentId, "u2");
});

test("branches: a chat that drops the tail leaves it as a branch", () => {
  const branches = createChatBranches();
  branches.record(messages("u1", "a1", "u2", "a2"));
  assert.deepEqual(ids(branches.record(messages("u1", "a1"))), ["u1", "a1"]);
  assert.ok(nodes(branches).a2);
  assert.deepEqual(branches.record(messages("u1", "a1", "u3")).branches, {
    u3: { index: 1, count: 2, key: "u2" },
  });
});

test("branches: a user message changed under its id keeps its old version", () => {
  const branches = createChatBranches();
  branches.record(messages("u1", "a1", "u2", "a2"));
  const state = branches.record([message("u1"), message("a1"), message("u2", "user", "edited")]);

  assert.deepEqual(ids(state), ["u1", "a1", "u2"]);
  assert.equal(state.messages[2].parts[0].text, "edited");
  assert.deepEqual(state.branches, { u2: { index: 1, count: 2, key: "u2" } });
  const old = nodes(branches)["u2:1"];
  assert.equal(old.parentId, "a1");
  assert.equal(old.message.parts[0].text, "u2");
  assert.equal(nodes(branches).a2.parentId, "u2:1");

  branches.record([message("u1"), message("a1"), message("u2", "user", "again")]);
  assert.equal(nodes(branches)["u2:2"].message.parts[0].text, "edited");
  assert.deepEqual(branches.get().branches, { u2: { index: 2, count: 3, key: "u2" } });
});

test("branches: a user message changed back to an earlier version picks that version", () => {
  const branches = createChatBranches();
  branches.record(messages("u1", "a1"));
  branches.record([message("u1", "user", "edited")]);
  const state = branches.record(messages("u1", "a1"));

  assert.deepEqual(state.branches, { u1: { index: 0, count: 2, key: "u1" } });
  assert.equal(state.messages[0].parts[0].text, "u1");
  assert.equal(nodes(branches).a1.parentId, "u1:1");
});

test("branches: an id repeated in one history gets its own node", () => {
  const branches = createChatBranches();
  branches.record(messages("u1", "a1", "u1"));
  assert.deepEqual(
    branches.snapshot().nodes.map((node) => [node.id, node.parentId]),
    [
      ["u1", null],
      ["a1", "u1"],
      ["u1:1", "a1"],
    ],
  );
});

test("branches: an empty history keeps every message", () => {
  const branches = createChatBranches();
  branches.record(messages("u1", "a1"));
  assert.deepEqual(branches.record([]).messages, []);
  assert.deepEqual(ids(branches.record(messages("u1", "a1"))), ["u1", "a1"]);
  assert.equal(branches.snapshot().nodes.length, 2);
});

test("branches: assistant messages update in place", () => {
  const branches = createChatBranches();
  branches.record(messages("u1", "a1"));
  const state = branches.record([message("u1"), message("a1", "assistant", "rewritten")]);
  assert.deepEqual(state.branches, {});
  assert.equal(state.messages[1].parts[0].text, "rewritten");
});

test("branches: select follows the versions last shown to a leaf", () => {
  const branches = createChatBranches();
  branches.record(messages("u1", "a1", "u2", "a2", "u4", "a4"));
  branches.record(messages("u1", "a1", "u2", "a2", "u5", "a5"));
  branches.record(messages("u1", "a1", "u3", "a3"));

  assert.deepEqual(
    branches.select("u3", 0).map((each) => each.id),
    ["u1", "a1", "u2", "a2", "u5", "a5"],
  );
  assert.deepEqual(branches.get().branches, {
    u2: { index: 0, count: 2, key: "u2" },
    u5: { index: 1, count: 2, key: "u4" },
  });
  assert.deepEqual(
    branches.select("u2", 1).map((each) => each.id),
    ["u1", "a1", "u3", "a3"],
  );
  assert.equal(branches.select("u3", 2), undefined);
  assert.equal(branches.select("missing", 0), undefined);
});

test("branches: a branch's index and count keep their objects", () => {
  const branches = createChatBranches();
  branches.record(messages("u1", "a1"));
  const before = branches.record(messages("u2", "a2")).branches;
  assert.deepEqual(before, { u2: { index: 1, count: 2, key: "u1" } });
  assert.equal(branches.record([message("u2"), message("a2", "assistant", "more")]).branches, before);
});

test("branches: snapshot then restore gives the same versions", () => {
  const branches = createChatBranches();
  branches.record(messages("u1", "a1", "u2", "a2"));
  branches.record([message("u1"), message("a1"), message("u2", "user", "edited"), message("a3")]);
  branches.record(messages("u1", "a1", "u4"));
  branches.select("u4", 1);
  const stored = JSON.parse(JSON.stringify(branches.snapshot()));

  const copy = createChatBranches(stored);
  assert.deepEqual(copy.snapshot(), stored);
  assert.deepEqual(ids(copy.get()), ids(branches.get()));
  assert.deepEqual(copy.get().branches, branches.get().branches);
  assert.deepEqual(ids(copy.get()), ["u1", "a1", "u2", "a3"]);
  assert.deepEqual(
    copy.select("u2", 0).map((each) => each.id),
    branches.select("u2", 0).map((each) => each.id),
  );
  // A chat started with the saved path matches it.
  const again = createChatBranches(stored);
  const path = again.get().messages.map((each) => JSON.parse(JSON.stringify(each)));
  assert.equal(again.record(path).branches, again.get().branches);
});

test("branches: a long chat snapshots and restores with its versions", () => {
  const branches = createChatBranches();
  const chat = Array.from({ length: 20_000 }, (_, index) => message(`m${index}`));
  branches.record(chat);
  branches.record([...chat.slice(0, 1), message("other"), message("after")]);

  const stored = branches.snapshot();
  assert.equal(stored.nodes.length, 20_002);
  assert.deepEqual(
    stored.nodes.slice(-2).map(({ id, parentId }) => [id, parentId]),
    [
      ["other", "m0"],
      ["after", "other"],
    ],
  );
  assert.deepEqual(createChatBranches(stored).snapshot(), stored);
});

test("branches: restore refuses a child before its parent, keeping the versions", () => {
  const branches = createChatBranches();
  branches.record(messages("u1"));
  const before = branches.snapshot();
  assert.throws(
    () =>
      branches.restore({
        head: "b",
        nodes: [
          { id: "b", parentId: "a", message: message("b") },
          { id: "a", parentId: null, message: message("a") },
        ],
      }),
    /before its parent/,
  );
  assert.throws(() =>
    branches.restore({ head: "x", nodes: [{ id: "a", parentId: null, message: message("a") }] }),
  );
  assert.deepEqual(branches.snapshot(), before);
});

function setup(options = {}) {
  const agent = createMockAgent();
  const branches = createChatBranches();
  const view = createChatView({ branches, ...options });
  const chat = new FixtureChat({ transport: agent.transport, onWrite: () => view.read(chat) });
  return { agent, branches, view, chat, actions: view.actions(chat), now: () => view.read(chat) };
}

const at = (message) => message.branch && { ...message.branch, key: undefined };
const branchOf = (index, count, disabled = false) => ({ index, count, disabled, key: undefined });
const texts = (state) => state.messages.map((each) => each.parts.map((part) => part.text ?? "").join(""));

test("chat branches: edit through sendMessage({ messageId }) keeps the old turn as a sibling", async () => {
  const { actions, now, chat } = setup();
  await actions.submit({ text: "text" });
  const [first, answer] = now().messages;
  await actions.edit(first.id, "reasoning");

  const state = now();
  assert.equal(state.messages[0].id, first.id);
  assert.equal(state.messages[0].parts[0].text, "reasoning");
  assert.deepEqual(at(state.messages[0]), branchOf(1, 2, false));
  assert.notEqual(state.messages[1].id, answer.id);
  assert.equal(state.messages.length, 2);

  assert.equal(actions.switchBranch(first.id, 0), true);
  assert.deepEqual(texts(now()), ["text", "Here is a short answer in a few words. "]);
  assert.equal(chat.messages[1].id, answer.id);
  assert.deepEqual(at(now().messages[0]), branchOf(0, 2, false));
});

test("chat branches: an edit keeps the message's files", async () => {
  const { actions, chat } = setup();
  const file = {
    type: "file",
    mediaType: "text/plain",
    filename: "a.txt",
    url: "data:text/plain;base64,YQ==",
  };
  await chat.sendMessage({ text: "text", files: [file] });
  await actions.edit(chat.messages[0].id, "reasoning");
  assert.deepEqual(
    chat.messages[0].parts.map((part) => part.type),
    ["file", "text"],
  );
});

test("chat branches: regenerate keeps the old answer", async () => {
  const { actions, now, chat } = setup();
  await actions.submit({ text: "text" });
  const answer = now().messages[1];
  await actions.regenerate(answer.id);

  const state = now();
  assert.notEqual(state.messages[1].id, answer.id);
  assert.deepEqual(at(state.messages[1]), branchOf(1, 2, false));
  assert.equal(state.messages[0].branch, undefined);
  assert.equal(actions.switchBranch(state.messages[1].id, 0), true);
  assert.equal(chat.messages[1].id, answer.id);
});

test("chat branches: switching writes the path through setMessages, or messages", async () => {
  const { actions, chat, now } = setup();
  await actions.submit({ text: "text" });
  await actions.regenerate(now().messages[1].id);
  const written = [];
  chat.setMessages = (list) => {
    written.push(list);
    chat.messages = list;
  };
  assert.equal(actions.switchBranch(now().messages[1].id, 0), true);
  assert.equal(written.length, 1);
  assert.equal(written[0].length, 2);

  delete chat.setMessages;
  assert.equal(actions.switchBranch(now().messages[1].id, 1), true);
  assert.deepEqual(at(now().messages[1]), branchOf(1, 2, false));
});

test("chat branches: switching is refused while the chat runs", async () => {
  const { actions, agent, now, chat } = setup();
  await actions.submit({ text: "text" });
  await actions.regenerate(now().messages[1].id);
  const kept = chat.messages;

  const running = actions.submit({ text: "endless" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(now().running, true);
  assert.deepEqual(at(now().messages[1]), branchOf(1, 2, true));
  assert.equal(actions.switchBranch(now().messages[1].id, 0), false);
  assert.equal(chat.messages[1], kept[1]);
  agent.end();
  await running;
  assert.equal(now().messages[1].branch.disabled, false);
  assert.equal(actions.switchBranch("missing", 0), false);
});

test("chat branches: without branches, edit and regenerate replace and switching is refused", async () => {
  const agent = createMockAgent();
  const view = createChatView();
  const chat = new FixtureChat({ transport: agent.transport });
  const actions = view.actions(chat);
  await actions.submit({ text: "text" });
  await actions.regenerate(chat.messages[1].id);
  const rows = view.read(chat).messages;
  assert.equal(rows[1].branch, undefined);
  // Edit and Regenerate still reach the rows; they replace.
  assert.deepEqual(
    rows.map((row) => row.revisable),
    [true, true],
  );
  assert.equal(actions.switchBranch(chat.messages[1].id, 0), false);
  await assert.rejects(actions.edit(chat.messages[1].id, "x"), /no user message/);
});

test("chat branches: a row keeps its object while its branch doesn't change", async () => {
  const { actions, now } = setup();
  await actions.submit({ text: "text" });
  await actions.regenerate(now().messages[1].id);
  await actions.submit({ text: "text" });
  const first = now();
  const second = now();
  assert.equal(second.messages[1], first.messages[1]);
  assert.ok(second.messages[1].branch);
});

test("chat branches: an answer's versions share one row key, so switching keeps the row", async () => {
  const { actions, now } = setup();
  await actions.submit({ text: "text" });
  const first = now().messages[1];
  await actions.regenerate(first.id);
  assert.equal(now().messages[1].branch.key, first.id);
  actions.switchBranch(now().messages[1].id, 0);
  assert.equal(now().messages[1].id, first.id);
  assert.equal(now().messages[1].branch.key, first.id);
});

test("chat branches: switching away from a failed turn clears the chat's error", async () => {
  const { actions, agent, now, chat } = setup();
  await actions.submit({ text: "text" });
  await actions.regenerate(now().messages[1].id);
  await actions.submit({ text: "fail" });
  assert.equal(chat.status, "error");
  assert.equal(now().messages.at(-1).status, "error");
  assert.equal(actions.switchBranch(now().messages[1].id, 0), true);
  assert.equal(chat.status, "ready");
  assert.deepEqual(
    now().messages.map((message) => message.status),
    ["complete", "complete"],
  );
});

test("chat branches: a steered answer's switcher and Regenerate sit on its last piece", async () => {
  const agent = createMockAgent();
  const branches = createChatBranches();
  const view = createChatView({ branches });
  const steered = {
    id: "s1",
    role: "assistant",
    parts: [
      { type: "steering-message", id: "st1", parts: [{ type: "text", text: "Use Texas." }] },
      { type: "text", text: "Paris, Texas is sunny.", state: "done" },
    ],
  };
  const chat = new FixtureChat({
    transport: agent.transport,
    messages: [message("u1", "user", "text"), steered],
  });
  const actions = view.actions(chat);
  view.read(chat);
  await actions.regenerate("s1:after:st1");
  assert.equal(actions.switchBranch(chat.messages[1].id, 0), true);

  const rows = view.read(chat).messages;
  assert.deepEqual(
    rows.map((row) => [row.id, row.revisable === true, row.branch?.index]),
    [
      ["u1", true, undefined],
      ["s1:steer:st1", false, undefined],
      ["s1:after:st1", true, 0],
    ],
  );
});

test("chat branches: a chat whose messages can't be written refuses the switch", async () => {
  const { actions, now, chat } = setup();
  await actions.submit({ text: "text" });
  await actions.regenerate(now().messages[1].id);
  const shown = chat.messages[1];
  chat.setMessages = () => {
    throw new Error("read-only");
  };
  assert.equal(actions.switchBranch(now().messages[1].id, 0), false);
  assert.equal(chat.messages[1], shown);
  assert.deepEqual(at(now().messages[1]), branchOf(1, 2, false));
});

test("chat rewind: drops a person's message and what came after, giving its text back", async () => {
  const { actions, now, chat } = setup();
  await actions.submit({ text: "first" });
  await actions.submit({ text: "second" });
  const second = now().messages[2];
  assert.equal(await actions.rewind(second.id), "second");
  assert.deepEqual(texts(now()).slice(0, 1), ["first"]);
  assert.equal(chat.messages.length, 2);

  // The rewound turn stays a branch once the person sends again from there.
  await actions.submit({ text: "third" });
  assert.deepEqual(at(now().messages[2]), branchOf(1, 2, false));
  assert.equal(actions.switchBranch(now().messages[2].id, 0), true);
  assert.equal(texts(now())[2], "second");

  await assert.rejects(actions.rewind(now().messages[1].id), /no user message/);
  await assert.rejects(actions.rewind("missing"), /no user message/);
});

test("chat rewind: a second rewind whose message the first removed fails without touching the chat", async () => {
  const { actions, chat } = setup();
  await actions.submit({ text: "first" });
  await actions.submit({ text: "second" });
  await actions.submit({ text: "third" });
  const [second, third] = [chat.messages[2].id, chat.messages[4].id];
  const results = await Promise.allSettled([actions.rewind(second), actions.rewind(third)]);
  assert.equal(results[0].value, "second");
  assert.match(String(results[1].reason), /no user message/);
  assert.deepEqual(
    chat.messages.map((message) => message.role),
    ["user", "assistant"],
  );
});

test("chat rewind: a running turn stops first", async () => {
  const { actions, now, chat } = setup();
  await actions.submit({ text: "first" });
  const running = actions.submit({ text: "endless" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(now().running, true);
  assert.equal(await actions.rewind(chat.messages[2].id), "endless");
  assert.equal(now().running, false);
  assert.equal(chat.messages.length, 2);
  await running;
});
