<script setup lang="ts">
import { registerShortcut } from "@ui-sdk/core/shortcuts";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { Picker, PickerBackdrop, PickerContent } from "@/components/ui/vue/picker";

const files = Array.from({ length: 300 }, (_, index) => ({
  value: `file-${index}`,
  label: `src/components/part-${index}.tsx`,
  group: "Files",
}));

const recents = [
  { value: "new-chat", label: "New chat", group: "Recent", shortcut: "mod+shift+o" },
  { value: "file-12", label: "src/components/part-12.tsx", group: "Recent" },
];

const open = ref(false);
const wrap = ref(true);
const items = computed(() => [
  { value: "new-chat", label: "New chat", group: "General", shortcut: "mod+shift+o" },
  { value: "settings", label: "Open settings", group: "General", shortcut: "mod+," },
  // A toggle shows a check while it's on, and keeps the palette open.
  { value: "wrap", label: "Word wrap", group: "View", checked: wrap.value, closeOnSelect: false },
  ...files,
]);

// The host owns the keys: Mod+K opens the palette from anywhere on the page.
let unregister: (() => void) | undefined;
onMounted(() => {
  unregister = registerShortcut("mod+k", () => (open.value = true), { description: "Command palette" });
});
onUnmounted(() => unregister?.());

function onSelect(value: string) {
  if (value === "wrap") wrap.value = !wrap.value;
}
</script>

<template>
  <textarea id="palette-editor" aria-label="Message" placeholder="Press Ctrl+K or ⌘K" />
  <Picker
    label="Command palette"
    placeholder="Type a command…"
    popup="dialog"
    :items="items"
    :empty-items="recents"
    :open="open"
    @open-change="(next: boolean) => (open = next)"
    @select="onSelect"
  >
    <PickerBackdrop />
    <PickerContent final-focus="#palette-editor" />
  </Picker>
</template>
