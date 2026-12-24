<script setup lang="ts">
import { MODEL_MARKS, type SvgIcon } from "@kind-ui/agent-ui/core";
import { ModelSelector } from "@/components/ui/vue/model-selector";

// The model marks Agent UI ships, from svg-logos (CC0), as image URLs. An image can't take `currentColor`, so GPT's and
// Grok's are a gray that reads in light and dark.
const logo = ({ body, width, height }: SvgIcon, fill = "") =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" ${fill}>${body}</svg>`,
  )}`;

const claude = logo(MODEL_MARKS.claude);
const gpt = logo(MODEL_MARKS.gpt, 'fill="#888"');
const gemini = logo(MODEL_MARKS.gemini);
const grok = logo(MODEL_MARKS.grok, 'fill="#888"');
const mai = logo(MODEL_MARKS.mai);

const models = [
  { id: "claude-opus-5.5", name: "Claude Opus 5.5", group: "Anthropic", icon: claude },
  { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5", group: "Anthropic", icon: claude },
  { id: "gpt-6.1-sol", name: "GPT-6.1 Sol", group: "OpenAI", icon: gpt },
  { id: "gpt-6.1-terra", name: "GPT-6.1 Terra", group: "OpenAI", icon: gpt },
  { id: "gemini-4-argon", name: "Gemini 4 Argon", group: "Google", icon: gemini },
  { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", group: "Google", icon: gemini },
  { id: "mai-code-2", name: "MAI Code 2", group: "Microsoft", icon: mai },
  { id: "grok-4.7", name: "Grok 4.7", group: "xAI", icon: grok },
];
</script>

<template>
  <ModelSelector
    :models="models"
    default-value="claude-sonnet-5.5"
    provider-rail
    :default-favorites="['claude-sonnet-5.5', 'gpt-6.1-sol']"
    :default-recents="['gemini-4-argon']"
  />
</template>
