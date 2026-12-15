<script setup lang="ts">
import { MODEL_MARKS, type SvgIcon } from "@kind-ui/agent-ui/core";
import { ref } from "vue";
import { Composer, ComposerInput, ComposerSubmit } from "@/components/ui/vue/composer";
import { ModelSelector } from "@/components/ui/vue/model-selector";
import { ReasoningEffort } from "@/components/ui/vue/reasoning-effort";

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
  {
    id: "claude-opus-5.5",
    name: "Claude Opus 5.5",
    group: "Anthropic",
    description: "Not on your plan",
    disabled: true,
    icon: claude,
  },
  { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5", group: "Anthropic", icon: claude },
  { id: "gpt-6.1-sol", name: "GPT-6.1 Sol", group: "OpenAI", description: "Deep reasoning", icon: gpt },
  {
    id: "gpt-6.1-terra",
    name: "GPT-6.1 Terra",
    group: "OpenAI",
    description: "Fast and affordable",
    icon: gpt,
  },
  {
    id: "mai-code-2",
    name: "MAI Code 2",
    group: "Microsoft",
    description: "Built for code",
    icon: mai,
  },
  {
    id: "gemini-4-argon",
    name: "Gemini 4 Argon",
    group: "Google",
    description: "Long context",
    icon: gemini,
  },
];

const moreModels = [
  { id: "gpt-6-astra", name: "GPT-6 Astra", group: "OpenAI", icon: gpt },
  { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", group: "OpenAI", icon: gpt },
  { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", group: "Google", icon: gemini },
  { id: "grok-4.7", name: "Grok 4.7", group: "xAI", icon: grok },
];

const allModels = [...models, ...moreModels];
const actions = [{ id: "more", label: "More models" }];

const model = ref<string | null>("claude-sonnet-5.5");
const effort = ref<string | null>("medium");
const showAll = ref(false);
const ignore = () => undefined;
</script>

<template>
  <Composer aria-label="Message" class="w-full max-w-xl" :on-submit="ignore">
    <ComposerInput aria-label="Prompt" placeholder="Ask anything" />
    <div class="flex min-w-0 flex-wrap items-center gap-2" style="grid-area: attach">
      <ModelSelector
        v-model:value="model"
        :models="showAll ? allModels : models"
        :actions="showAll ? undefined : actions"
        :on-action="showAll ? undefined : () => (showAll = true)"
      />
      <ReasoningEffort v-model:value="effort" />
    </div>
    <ComposerSubmit />
  </Composer>
</template>
