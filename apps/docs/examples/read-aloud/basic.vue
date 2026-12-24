<script setup lang="ts">
import { createSpeechSynthesis } from "@kind-ui/agent-ui/core";
import { ReadAloud } from "@/components/ui/vue/read-aloud";

const speech = createSpeechSynthesis();
const text =
  "Retries now wait a little longer each time, up to 30 seconds, so a flaky network no longer fails the export. Failed batches are kept and sent again on the next run.";
</script>

<template>
  <ReadAloud :speech="speech" :text="text" />
</template>
