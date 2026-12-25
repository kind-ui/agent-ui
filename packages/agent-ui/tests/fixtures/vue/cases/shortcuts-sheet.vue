<script lang="ts">
export const variants = ["all", "empty"] as const;
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import { ShortcutsSheet } from "../../../../src/vue/shortcuts-sheet.js";
import { registerPageShortcut, sheetGroupLabels, sheetItems } from "../../shared/shell-keys.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();
const empty = props.variant === "empty";
let unregister = () => {};

onMounted(() => {
  if (!empty) unregister = registerPageShortcut();
});
onBeforeUnmount(() => unregister());
</script>

<template>
  <div class="p-6">
    <ShortcutsSheet
      id="sheet"
      :shortcut="empty ? undefined : '?'"
      :items="empty ? [] : sheetItems"
      :group-labels="sheetGroupLabels"
    />
  </div>
</template>
