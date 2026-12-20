<script setup lang="ts">
import { ToolFrame } from "@/components/ui/vue/tool-frame";
import { call, callTool, resource } from "./view";
</script>

<template>
  <ToolFrame label="Forecast" :resource="resource" :call="call" :on-tool-call="callTool" class="w-full" />
</template>
