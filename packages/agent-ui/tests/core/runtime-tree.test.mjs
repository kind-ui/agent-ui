import assert from "node:assert/strict";
import { test } from "node:test";
import { createMessageTree } from "@kind-ui/agent-ui/core";
import { createRuntimeStore } from "../../dist/core/runtime-store.js";

const message = (id, role, text) => ({
  id,
  role,
  status: "complete",
  parts: [{ type: "text", id: `${id}-text`, text, state: "done" }],
});
/** A backend entry whose native message is its id, so paths read as id lists. */
const entry = (id, role = id.startsWith("u") ? "user" : "assistant", text = id) => ({
  native: id,
  message: message(id, role, text),
});
const entries = (...ids) => ids.map((id) => entry(id));
const ids = (tree) => tree.get().path.map((node) => node.id);

test("message tree: equal ids keep their objects", () => {
  const tree = createMessageTree();
  const backend = entries("u1", "a1", "u2", "a2");
  const first = tree.reconcile(backend);
  const second = tree.reconcile([...backend.slice(0, 3), entry("a2", "assistant", "a2 more")]);

  assert.deepEqual(ids(tree), ["u1", "a1", "u2", "a2"]);
  for (const index of [0, 1, 2]) assert.equal(second.path[index], first.path[index]);
  assert.notEqual(second.path[3], first.path[3]);
  assert.equal(second.path[3].message.parts[0].text, "a2 more");
  assert.equal(tree.reconcile([...backend.slice(0, 3), second.path[3]]), second);
});

test("message tree: a differing id makes a sibling branch and keeps the old rest", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1", "u2", "a2"));
  const snapshot = tree.reconcile(entries("u1", "a1", "u3", "a3"));

  assert.deepEqual(ids(tree), ["u1", "a1", "u3", "a3"]);
  assert.deepEqual(snapshot.branches, { u3: { index: 1, count: 2 } });
  assert.equal(tree.node("u2").parentId, "a1");
  assert.equal(tree.node("a2").parentId, "u2");
});

test("message tree: a host that drops the tail leaves it as a branch", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1", "u2", "a2"));
  tree.reconcile(entries("u1", "a1"));
  assert.deepEqual(ids(tree), ["u1", "a1"]);
  assert.ok(tree.node("a2"));

  tree.reconcile(entries("u1", "a1", "u3"));
  assert.deepEqual(tree.get().branches, { u3: { index: 1, count: 2 } });
});

test("message tree: a user message changed under its id outside a run keeps its old version", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1", "u2", "a2"));
  const snapshot = tree.reconcile([entry("u1"), entry("a1"), entry("u2", "user", "edited")]);

  assert.deepEqual(ids(tree), ["u1", "a1", "u2"]);
  assert.equal(snapshot.path[2].message.parts[0].text, "edited");
  assert.deepEqual(snapshot.branches, { u2: { index: 1, count: 2 } });
  const old = tree.node("u2:1");
  assert.equal(old.parentId, "a1");
  assert.equal(old.message.parts[0].text, "u2");
  assert.equal(tree.node("a2").parentId, "u2:1");

  tree.reconcile([entry("u1"), entry("a1"), entry("u2", "user", "again")]);
  assert.equal(tree.node("u2:2").message.parts[0].text, "edited");
  assert.deepEqual(tree.get().branches, { u2: { index: 2, count: 3 } });
});

test("message tree: a user message changed back to an earlier version picks that version", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1"));
  tree.reconcile([entry("u1", "user", "edited")]);
  tree.reconcile([entry("u1"), entry("a1")]);

  assert.deepEqual(ids(tree), ["u1:1", "a1"]);
  assert.deepEqual(tree.get().branches, { u1: { index: 0, count: 2 } });
});

test("message tree: an id repeated in one history gets its own node", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1", "u1"));
  assert.deepEqual(ids(tree), ["u1", "a1", "u1:1"]);
  assert.equal(tree.node("u1:1").parentId, "a1");
});

test("message tree: an empty history keeps every message", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1"));
  assert.deepEqual(tree.reconcile([]).path, []);
  assert.equal(tree.get().head, null);
  assert.deepEqual(
    tree.reconcile(entries("u1", "a1")).path.map((node) => node.id),
    ["u1", "a1"],
  );
  assert.equal(tree.export().nodes.length, 2);
});

test("message tree: assistant messages and the run in flight update in place", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1"));
  tree.reconcile([entry("u1"), entry("a1", "assistant", "rewritten")]);
  tree.reconcile([entry("u1", "user", "while running"), entry("a1")], { live: new Set(["u1"]) });

  assert.deepEqual(ids(tree), ["u1", "a1"]);
  assert.deepEqual(tree.get().branches, {});
  assert.equal(tree.get().path[0].message.parts[0].text, "while running");
  assert.equal(tree.node("u1:1"), undefined);
});

test("message tree: edit plans the path to the parent", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1", "u2", "a2"));

  assert.deepEqual(tree.planEdit("u2"), { parentId: "a1", history: ["u1", "a1"] });
  assert.deepEqual(tree.planEdit("u1"), { parentId: null, history: [] });
  assert.equal(tree.planEdit("a1"), undefined);
  assert.equal(tree.planEdit("missing"), undefined);
  assert.deepEqual(ids(tree), ["u1", "a1", "u2", "a2"]);
});

test("message tree: regenerate plans the path through the parent", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1", "u2", "a2"));

  assert.deepEqual(tree.planRegenerate("a2"), { parentId: "u2", history: ["u1", "a1", "u2"] });
  assert.equal(tree.planRegenerate("u2"), undefined);

  tree.reconcile(entries("u1", "a1", "u2", "a3"));
  assert.deepEqual(tree.get().branches, { a3: { index: 1, count: 2 } });
});

test("message tree: switchBranch follows the last chosen child to a leaf", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1", "u2", "a2", "u4", "a4"));
  tree.reconcile(entries("u1", "a1", "u2", "a2", "u5", "a5"));
  tree.reconcile(entries("u1", "a1", "u3", "a3"));

  assert.deepEqual(tree.switchBranch("u3", 0), ["u1", "a1", "u2", "a2", "u5", "a5"]);
  assert.deepEqual(ids(tree), ["u1", "a1", "u2", "a2", "u5", "a5"]);
  assert.deepEqual(tree.get().branches, { u2: { index: 0, count: 2 }, u5: { index: 1, count: 2 } });

  assert.deepEqual(tree.switchBranch("u2", 1), ["u1", "a1", "u3", "a3"]);
  assert.equal(tree.switchBranch("u3", 2), undefined);
  assert.equal(tree.switchBranch("missing", 0), undefined);
});

test("message tree: rewind moves head to a user message's parent and returns its draft", () => {
  const tree = createMessageTree();
  const u2 = {
    native: "u2",
    message: {
      id: "u2",
      role: "user",
      status: "complete",
      parts: [
        { type: "text", id: "t1", text: "Fix the", state: "done" },
        { type: "file", id: "f1", name: "a.png", mediaType: "image/png", url: "https://x.test/a.png" },
        { type: "text", id: "t2", text: "login", state: "done" },
      ],
    },
  };
  tree.reconcile([entry("u1"), entry("a1"), u2, entry("a2")]);

  assert.deepEqual(tree.rewind("u2"), {
    history: ["u1", "a1"],
    draft: {
      text: "Fix the\nlogin",
      attachments: [{ url: "https://x.test/a.png", mediaType: "image/png", name: "a.png" }],
    },
  });
  assert.deepEqual(ids(tree), ["u1", "a1"]);
  assert.ok(tree.node("a2"));
  assert.equal(tree.rewind("a1"), undefined);
});

test("message tree: branches index and count keep their objects", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1"));
  tree.reconcile(entries("u2", "a2"));
  const before = tree.get().branches;
  assert.deepEqual(before, { u2: { index: 1, count: 2 } });

  tree.reconcile([entry("u2"), entry("a2", "assistant", "more")]);
  assert.equal(tree.get().branches, before);
});

test("message tree: export then import gives an equal tree", () => {
  const tree = createMessageTree();
  tree.reconcile(entries("u1", "a1", "u2", "a2"));
  tree.reconcile([entry("u1"), entry("a1"), entry("u2", "user", "edited"), entry("a3")]);
  tree.reconcile(entries("u1", "a1", "u4"));
  tree.switchBranch("u4", 1);
  const stored = tree.export();

  const copy = createMessageTree();
  copy.import(stored, (native) => message(native, native.startsWith("u") ? "user" : "assistant", native));
  assert.deepEqual(copy.export(), stored);
  assert.deepEqual(ids(copy), ids(tree));
  assert.deepEqual(copy.get().branches, tree.get().branches);
  assert.deepEqual(ids(copy), ["u1", "a1", "u2", "a3"]);
  assert.deepEqual(copy.switchBranch("u2", 0), tree.switchBranch("u2", 0));
});

test("message tree: import rejects a child before its parent", () => {
  const tree = createMessageTree();
  const toMessage = (native) => message(native, "user", native);
  assert.throws(
    () =>
      tree.import(
        {
          head: "b",
          nodes: [
            { id: "b", parentId: "a", native: "b" },
            { id: "a", parentId: null, native: "a" },
          ],
        },
        toMessage,
      ),
    /before its parent/,
  );
  assert.throws(() =>
    tree.import({ head: "x", nodes: [{ id: "a", parentId: null, native: "a" }] }, toMessage),
  );
});

test("message tree store notifies once per microtask", async () => {
  const store = createRuntimeStore({ count: 0 });
  let calls = 0;
  const stop = store.subscribe(() => calls++);
  store.set({ count: 1 });
  store.set({ count: 2 });
  assert.equal(calls, 0);
  await Promise.resolve();
  assert.equal(calls, 1);
  assert.deepEqual(store.get(), { count: 2 });

  const same = store.get();
  store.set(same);
  await Promise.resolve();
  assert.equal(calls, 1);
  stop();
  store.set({ count: 3 });
  await Promise.resolve();
  assert.equal(calls, 1);

  await Promise.resolve();
  assert.equal(calls, 1);
});

test("message tree store skips a listener removed during the same notify", async () => {
  const store = createRuntimeStore(0);
  let removedCalls = 0;
  let stopRemoved = () => {};
  store.subscribe(() => stopRemoved());
  stopRemoved = store.subscribe(() => removedCalls++);
  store.set(1);
  await Promise.resolve();
  assert.equal(removedCalls, 0);
});
