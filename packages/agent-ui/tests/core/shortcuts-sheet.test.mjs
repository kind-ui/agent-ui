import assert from "node:assert/strict";
import { test } from "node:test";
import { kbdPrimitive, shortcutsSheetGroups, shortcutsSheetPrimitive } from "@kind-ui/agent-ui/core";

test("groups shortcuts by scope, General first and the rest in first-seen order, without wordless ones or repeats", () => {
  const groups = shortcutsSheetGroups(
    [
      { keys: "mod+f", hint: "Ctrl+F", description: "Find", scope: "conversation" },
      { keys: "mod+k", hint: "Ctrl+K", description: "Search chats" },
      { keys: "x", hint: "X" },
      { keys: "mod+k", hint: "Ctrl+K", description: "Search chats" },
    ],
    [
      { keys: "enter", description: "Send", group: "composer" },
      { keys: "", description: "Nothing" },
    ],
    { conversation: "Conversation", composer: "Composer" },
  );
  assert.deepEqual(
    groups.map((group) => [group.id, group.label, group.entries.map((entry) => entry.description)]),
    [
      ["general", "General", ["Search chats"]],
      ["conversation", "Conversation", ["Find"]],
      ["composer", "Composer", ["Send"]],
    ],
  );
  assert.match(groups[2].entries[0].hint, /Enter/);
  assert.equal(shortcutsSheetGroups([], [], { constructor: "x" })[0], undefined);
});

test("a server lists nothing, and opening offers close rather than open", () => {
  const sheet = shortcutsSheetPrimitive({ items: [{ keys: "enter", description: "Send" }] });
  assert.deepEqual(sheet.get().groups, []);
  assert.equal(sheet.get().label, "Keyboard shortcuts");
  assert.equal(typeof sheet.api.open, "function");
  sheet.api.open();
  assert.equal(sheet.get().open, true);
  assert.equal(sheet.api.open, undefined);
  assert.equal(typeof sheet.api.close, "function");
  assert.equal(shortcutsSheetPrimitive({ disabled: true }).api.open, undefined);
});

test("Kbd writes no keys until it binds, so a server renders none", () => {
  const kbd = kbdPrimitive({ keys: " mod+k " });
  assert.equal(kbd.get().keys, "mod+k");
  assert.equal(kbd.get().text, "");
});
