import type { PickerItem } from "@kind-ui/agent-ui";

/** The commands of a palette: a few with shortcuts, two toggles that keep it open, and enough files to virtualize. */
export function paletteItems(wrap: boolean): PickerItem<string>[] {
  return [
    { value: "new-chat", label: "New chat", group: "General", shortcut: "mod+shift+o" },
    { value: "settings", label: "Open settings", group: "General", shortcut: "mod+," },
    { value: "wrap", label: "Word wrap", group: "View", checked: wrap, closeOnSelect: false },
    { value: "minimap", label: "Minimap", group: "View", checked: false, disabled: true },
    ...Array.from({ length: 200 }, (_, index) => ({
      value: `file-${index}`,
      label: `src/module-${index}.ts`,
      group: "Files",
    })),
  ];
}

/** What shows before anything is typed. */
export const paletteRecents: PickerItem<string>[] = [
  { value: "settings", label: "Open settings", group: "Recent", shortcut: "mod+," },
  { value: "file-42", label: "src/module-42.ts", group: "Recent" },
];

/** Records what the palette ran, for specs to read from `window.kindHost`. */
export function paletteHost() {
  const selected: { value: string; reason: string }[] = [];
  return {
    host: { selected },
    record: (value: string, details: { reason: string }) => selected.push({ value, reason: details.reason }),
  };
}
