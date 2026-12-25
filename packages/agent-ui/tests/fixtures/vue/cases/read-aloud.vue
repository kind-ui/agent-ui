<script lang="ts">
export const variants = ["all", "no-speech"] as const;
</script>

<script setup lang="ts">
import { ReadAloud } from "../../../../src/vue/read-aloud.js";
import { fakeSpeech, readAloudText } from "../../shared/shell-keys.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();
const speech = props.variant === "no-speech" ? undefined : fakeSpeech();
</script>

<template>
  <div class="p-6">
    <ReadAloud id="reader" :speech="speech" :text="readAloudText" />
  </div>
</template>
