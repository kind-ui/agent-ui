<script lang="ts">
  import { registerShortcut } from "@ui-sdk/core/shortcuts";
  import { Picker, PickerBackdrop, PickerContent } from "@/components/ui/svelte/picker/index.js";

  const files = Array.from({ length: 300 }, (_, index) => ({
    value: `file-${index}`,
    label: `src/components/part-${index}.tsx`,
    group: "Files",
  }));

  const recents = [
    { value: "new-chat", label: "New chat", group: "Recent", shortcut: "mod+shift+o" },
    { value: "file-12", label: "src/components/part-12.tsx", group: "Recent" },
  ];

  let open = $state(false);
  let wrap = $state(true);
  const items = $derived([
    { value: "new-chat", label: "New chat", group: "General", shortcut: "mod+shift+o" },
    { value: "settings", label: "Open settings", group: "General", shortcut: "mod+," },
    // A toggle shows a check while it's on, and keeps the palette open.
    { value: "wrap", label: "Word wrap", group: "View", checked: wrap, closeOnSelect: false },
    ...files,
  ]);

  // The host owns the keys: Mod+K opens the palette from anywhere on the page.
  $effect(() =>
    registerShortcut(
      "mod+k",
      () => {
        open = true;
      },
      { description: "Command palette" },
    ),
  );
</script>

<textarea id="palette-editor" aria-label="Message" placeholder="Press Ctrl+K or ⌘K"></textarea>
<Picker
  label="Command palette"
  placeholder="Type a command…"
  popup="dialog"
  {items}
  emptyItems={recents}
  bind:open
  onSelect={(value: string) => {
    if (value === "wrap") wrap = !wrap;
  }}
>
  <PickerBackdrop /><PickerContent finalFocus="#palette-editor" />
</Picker>
