<script lang="ts">
export const variants = ["all"] as const;
</script>

<script setup lang="ts">
import { Kbd } from "../../../../src/vue/kbd.js";

defineProps<{ variant: string; params: URLSearchParams }>();
</script>

<template>
  <p class="p-6">
    Press <Kbd id="search" keys="mod+k" /> to search, <Kbd id="help" keys="?" /> for help, or
    <Kbd id="written">Esc</Kbd> to close.
  </p>
</template>
