import assert from "node:assert/strict";
import { test } from "node:test";
import { createApprovalRules } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { createChatThreads } from "@kind-ui/agent-ui/adapters/ai-sdk/threads";

test("a parent's approval inbox tracks only its current child requests and answers the owning chat", async () => {
  const parent = { id: "parent", title: "Review edits" };
  const child = { id: "child", title: "Fix imports", parentId: parent.id };
  const peer = { id: "peer", title: "Other task", parentId: "elsewhere" };
  const replies = [];
  const opened = new Map();
  let now = 0;
  const rules = createApprovalRules({ now: () => now, expiresAt: () => new Date(1000).toISOString() });
  const requests = (id) => [
    {
      id: `${id}-message`,
      role: "assistant",
      parts: [
        {
          type: "tool-edit",
          toolCallId: `${id}-call`,
          state: "approval-requested",
          input: {},
          approval: { id: "request" },
        },
      ],
    },
  ];
  const threads = createChatThreads(
    {
      initial: parent.id,
      approvals: () => rules,
      store: {
        list: async () => [parent, child, peer],
        load: async (id) => (id === parent.id ? [] : requests(id)),
      },
      chat: ({ id, messages }) => ({
        id,
        messages,
        status: "ready",
        stop() {},
        addToolApprovalResponse(response) {
          replies.push({ threadId: id, ...response });
          const part = messages[0].parts[0];
          part.state = "approval-responded";
          part.approval = { ...part.approval, ...response };
          this.changed();
        },
      }),
    },
    (chat, changed) => {
      opened.set(chat.id, chat);
      chat.changed = changed;
      return () => {};
    },
  );
  const off = threads.subscribe(() => {});
  try {
    await threads.refresh();
    await threads.open(child.id);
    assert.deepEqual(threads.get().childApprovals, []);
    await threads.open(peer.id);
    await threads.open(parent.id);
    const inbox = threads.get().childApprovals;
    assert.equal(inbox.length, 1);
    assert.equal(inbox[0].thread.id, child.id);
    assert.equal(inbox[0].approval.approvalId, "request");
    assert.equal(inbox[0].tool, "edit");
    assert.equal(inbox[0].approval.expiresAt, new Date(1000).toISOString());
    now = 1000;
    await assert.rejects(inbox[0].approve(), /no longer pending/i);
    await threads.refresh();
    assert.deepEqual(threads.get().childApprovals, []);
    now = 0;
    const childChat = opened.get(child.id);
    childChat.messages.unshift(...requests("earlier"));
    await threads.refresh();
    assert.deepEqual(threads.get().childApprovals, []);
    await assert.rejects(inbox[0].approve(), /no longer pending/i);
    childChat.messages.shift();
    childChat.messages[0].parts[0].input = { path: "changed.ts" };
    await threads.refresh();
    await assert.rejects(inbox[0].approve(), /no longer pending/i);
    const [current] = threads.get().childApprovals;
    await threads.open(peer.id);
    await assert.rejects(inbox[0].approve(), /no longer pending/i);
    await threads.open(parent.id);
    await current.deny({ reason: "Not this edit" });
    assert.deepEqual(replies, [
      { threadId: child.id, id: "request", approved: false, reason: "Not this edit" },
    ]);
    assert.equal(threads.get().value, parent.id);
    assert.deepEqual(threads.get().childApprovals, []);
    await assert.rejects(inbox[0].approve(), /no longer pending/i);
  } finally {
    off();
    threads.destroy();
  }
});
