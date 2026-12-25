"use client";
import { ShortcutsSheet } from "@/components/ui/shortcuts-sheet";

const items = [
  { keys: "enter", description: "Send", group: "composer" },
  { keys: "shift+enter", description: "New line", group: "composer" },
  { keys: "alt+up", description: "Edit the last queued message", group: "composer" },
];

export default function ShortcutsSheetExample() {
  return <ShortcutsSheet shortcut="?" items={items} groupLabels={{ composer: "Composer" }} />;
}
