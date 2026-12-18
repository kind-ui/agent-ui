<script lang="ts">
export const variants = ["html", "url", "same-origin", "scheme"] as const;
</script>

<script setup lang="ts">
import { PreviewFrame } from "../../../../src/vue/preview-frame.js";
import { PREVIEW_HTML } from "../../shared/sandbox-frames.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const src = {
  html: undefined,
  url: props.params.get("src") ?? "",
  "same-origin": "/",
  scheme: "javascript:alert(1)",
}[props.variant];
</script>

<template>
  <PreviewFrame
    id="preview"
    :label="variant === 'html' ? 'Landing page' : undefined"
    :html="variant === 'html' ? PREVIEW_HTML : undefined"
    :src="src"
    class="m-4 w-[56rem] max-w-[calc(100vw-2rem)]"
  />
</template>
