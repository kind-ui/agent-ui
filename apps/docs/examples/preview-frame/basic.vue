<script setup lang="ts">
import { PreviewFrame } from "@/components/ui/vue/preview-frame";
import { page } from "./page";
</script>

<template>
  <PreviewFrame label="Release notes" :html="page" class="w-full" />
</template>
