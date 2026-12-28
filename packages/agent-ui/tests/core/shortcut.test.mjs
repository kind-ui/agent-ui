import assert from "node:assert/strict";
import { test } from "node:test";
import { shortcutsSheetPrimitive, threadSearchPrimitive } from "@kind-ui/agent-ui/core";
import { shortcuts } from "@ui-sdk/core/shortcuts";

// An app's keymap, which components hand their commands to.
const keymap = () => {
  const commands = new Map();
  const register = (command) => {
    commands.set(command.description, command);
    return () => commands.delete(command.description);
  };
  return { commands, register };
};

test("a shortcut bound in the app's keymap runs there, shows its keys and isn't a page shortcut", () => {
  const { commands, register } = keymap();
  const search = threadSearchPrimitive({ threads: [], shortcut: { keys: "mod+p", register } });
  const unbind = search.api.bindKeys();
  assert.equal(search.get().shortcut, "mod+p");
  assert.deepEqual(shortcuts.list(), []);
  const command = commands.get("Search chats");
  assert.equal(command.keys, "mod+p");
  command.run();
  assert.equal(search.get().open, true);
  // An open search leaves the command to the app.
  search.api.setOpen(false);
  search.setOptions({ threads: [], disabled: true, shortcut: { keys: "mod+p", register } });
  command.run();
  assert.equal(search.get().open, false);
  unbind();
  assert.equal(commands.size, 0);
});

test("a binding written again with the same keys and register stays bound, and a new one replaces it", () => {
  const first = keymap();
  const second = keymap();
  let added = 0;
  const register = (command) => {
    added++;
    return first.register(command);
  };
  const sheet = shortcutsSheetPrimitive({ shortcut: { keys: "?", register } });
  const unbind = sheet.api.bindKeys();
  sheet.setOptions({ shortcut: { keys: "?", register } });
  assert.equal(added, 1);
  sheet.setOptions({ shortcut: { keys: "?", register: second.register } });
  assert.equal(first.commands.size, 0);
  assert.equal(second.commands.size, 1);
  sheet.setOptions({ shortcut: false });
  assert.equal(second.commands.size, 0);
  assert.equal(sheet.get().shortcut, undefined);
  unbind();
});

test("page keys are registered with UI SDK until the shortcut is `false`", () => {
  const sheet = shortcutsSheetPrimitive({ shortcut: "?" });
  const unbind = sheet.api.bindKeys();
  assert.deepEqual(
    shortcuts.list().map((entry) => entry.keys),
    ["?"],
  );
  sheet.setOptions({ shortcut: false });
  assert.deepEqual(shortcuts.list(), []);
  unbind();
});

test("with `registered` off, the sheet lists only the app's rows", (t) => {
  // The sheet reads shortcuts only in a browser.
  globalThis.document ??= {};
  t.after(() => delete globalThis.document);
  const off = shortcutsSheetPrimitive({ shortcut: "?" });
  const unbind = off.api.bindKeys();
  const items = [{ keys: "mod+shift+o", description: "New chat" }];
  const sheet = shortcutsSheetPrimitive({ items, registered: false });
  sheet.api.refresh();
  assert.deepEqual(
    sheet.get().groups.flatMap((group) => group.entries.map((entry) => entry.description)),
    ["New chat"],
  );
  sheet.setOptions({ items });
  sheet.api.refresh();
  assert.deepEqual(
    sheet.get().groups.flatMap((group) => group.entries.map((entry) => entry.description)),
    ["Keyboard shortcuts", "New chat"],
  );
  unbind();
});
