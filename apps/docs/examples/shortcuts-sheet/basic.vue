<script setup lang="ts">
import { ShortcutsSheet } from "@/components/ui/vue/shortcuts-sheet";

const items = [
  { keys: "enter", description: "Send", group: "composer" },
  { keys: "shift+enter", description: "New line", group: "composer" },
  { keys: "alt+up", description: "Edit the last queued message", group: "composer" },
];
</script>

<template>
  <ShortcutsSheet shortcut="?" :items="items" :group-labels="{ composer: 'Composer' }" />
</template>
