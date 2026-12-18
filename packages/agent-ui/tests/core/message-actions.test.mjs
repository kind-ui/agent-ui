import assert from "node:assert/strict";
import { test } from "node:test";
import { chatMarkdown, editNote } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
import { messagePrimitive } from "@kind-ui/agent-ui/core";

const written = [];
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: { clipboard: { writeText: async (text) => void written.push(text) } },
});

test("the More menu offers the Markdown rows with `markdown` and Download chat with `onDownloadChat`", () => {
  const message = messagePrimitive({ text: "Hello" });
  const values = () => message.get().moreItems.map((item) => item.value);
  assert.deepEqual(values(), []);
  assert.equal(message.api.copyMarkdown, undefined);
  assert.equal(message.api.downloadChat, undefined);

  let downloads = 0;
  message.setOptions({ text: "Hello", markdown: "**Hello**", onDownloadChat: () => downloads++ });
  assert.deepEqual(values(), ["copy-markdown", "download", "download-chat"]);
  message.api.moreState(message.get()).onAction("download-chat");
  message.api.downloadChat();
  assert.equal(downloads, 2);

  message.setOptions({ text: "Hello" });
  assert.equal(message.api.download, undefined);
});

test("Copy writes `text` and Copy as Markdown writes `markdown`", async () => {
  written.length = 0;
  const message = messagePrimitive({ text: "Hello", markdown: "**Hello**" });
  await message.api.copy();
  await message.api.copyMarkdown();
  assert.deepEqual(written, ["Hello", "**Hello**"]);
});

test("an unknown actions visibility reads as the default", () => {
  const message = messagePrimitive({ actionsVisibility: "sometimes" });
  assert.equal(message.get().actionsVisibility, "last");
  message.setOptions({ actionsVisibility: "hover" });
  assert.equal(message.get().actionsVisibility, "hover");
});

test("the chat as Markdown holds each settled message's text under who wrote it", () => {
  const text = (value) => [{ type: "text", text: value }];
  const markdown = chatMarkdown([
    { role: "user", parts: text("Why?"), status: "complete" },
    { role: "assistant", parts: [{ type: "step" }], status: "complete" },
    { role: "assistant", parts: text("Because."), status: "complete" },
    { role: "assistant", parts: text("Still writ"), status: "streaming" },
  ]);
  assert.equal(markdown, "## You\n\nWhy?\n\n## Assistant\n\nBecause.\n");
});

test("an edit's note counts the replies after the message, not unsent steers or a steered answer's pieces", () => {
  const rows = (...ids) => ids.map((id) => ({ id }));
  assert.equal(editNote(rows("u0"), "u0", true), undefined);
  assert.equal(editNote(rows("u0", "a0"), "u0", true), "1 reply stays on the old branch");
  assert.equal(
    editNote(
      [...rows("u0", "a0", "a0:steer:s1", "a0:after:s1"), { id: "steer:s2", delivery: "steering" }],
      "u0",
      true,
    ),
    "1 reply stays on the old branch",
  );
  assert.equal(editNote(rows("u0", "a0", "u1", "a1"), "u0", true), "3 replies stay on the old branch");
  assert.equal(editNote(rows("u0", "a0", "u1"), "u0", false), "2 replies will be removed");
});
