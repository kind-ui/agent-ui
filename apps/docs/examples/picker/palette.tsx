"use client";
import { registerShortcut } from "@ui-sdk/core/shortcuts";
import { useEffect, useState } from "react";
import { Picker, PickerBackdrop, PickerContent } from "@/components/ui/picker";

const files = Array.from({ length: 300 }, (_, index) => ({
  value: `file-${index}`,
  label: `src/components/part-${index}.tsx`,
  group: "Files",
}));

const recents = [
  { value: "new-chat", label: "New chat", group: "Recent", shortcut: "mod+shift+o" },
  { value: "file-12", label: "src/components/part-12.tsx", group: "Recent" },
];

export default function PickerPaletteExample() {
  const [open, setOpen] = useState(false);
  const [wrap, setWrap] = useState(true);
  // The host owns the keys: Mod+K opens the palette from anywhere on the page.
  useEffect(() => registerShortcut("mod+k", () => setOpen(true), { description: "Command palette" }), []);
  const items = [
    { value: "new-chat", label: "New chat", group: "General", shortcut: "mod+shift+o" },
    { value: "settings", label: "Open settings", group: "General", shortcut: "mod+," },
    // A toggle shows a check while it's on, and keeps the palette open.
    { value: "wrap", label: "Word wrap", group: "View", checked: wrap, closeOnSelect: false },
    ...files,
  ];
  return (
    <>
      <textarea id="palette-editor" aria-label="Message" placeholder="Press Ctrl+K or ⌘K" />
      <Picker
        label="Command palette"
        placeholder="Type a command…"
        popup="dialog"
        items={items}
        emptyItems={recents}
        open={open}
        onOpenChange={setOpen}
        onSelect={(value) => {
          if (value === "wrap") setWrap(!wrap);
        }}
      >
        <PickerBackdrop />
        <PickerContent finalFocus="#palette-editor" />
      </Picker>
    </>
  );
}
