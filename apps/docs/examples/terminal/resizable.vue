<script setup lang="ts">
import { Terminal } from "@/components/ui/vue/terminal";

const output = Array.from({ length: 40 }, (_, index) => `✓ Task ${index + 1} finished`).join("\n");
</script>

<template>
  <Terminal command="npm run verify" :output="output" :exit-code="0" default-open resizable class="w-full" />
</template>
