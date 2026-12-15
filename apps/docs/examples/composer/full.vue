<script setup lang="ts">
import type { EffortLevel, ModelOption, SettingsEntry, SettingsValues } from "@kind-ui/agent-ui";
import {
  type ComposerDraft,
  type DictationEvent,
  type DictationSource,
  MODEL_MARKS,
  type SvgIcon,
} from "@kind-ui/agent-ui/core";
import { shallowRef } from "vue";
import { AddMenu } from "@/components/ui/vue/add-menu";
import { ApprovalMode } from "@/components/ui/vue/approval-mode";
import { Composer, ComposerInput, ComposerSubmit } from "@/components/ui/vue/composer";
import { ContextBar } from "@/components/ui/vue/context-bar";
import { Dictation } from "@/components/ui/vue/dictation";
import { ModelControl } from "@/components/ui/vue/model-control";

const props = withDefaults(
  defineProps<{
    onSubmit?: (draft: ComposerDraft) => Promise<void> | void;
    disabled?: boolean;
    placeholder?: string;
  }>(),
  { onSubmit: () => new Promise<void>((resolve) => setTimeout(resolve, 1000)), placeholder: "Ask anything…" },
);

// The model marks Agent UI ships, from svg-logos (CC0), as image URLs. An image can't take `currentColor`, so GPT's and
// Grok's are a gray that reads in light and dark.
const logo = ({ body, width, height }: SvgIcon, fill = "") =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" ${fill}>${body}</svg>`,
  )}`;

const claude = logo(MODEL_MARKS.claude);
const gpt = logo(MODEL_MARKS.gpt, 'fill="#888"');

const addItems = [
  { id: "client", label: "Open file", description: "src/lib/client.ts" },
  { id: "tests", label: "Test folder", description: "src/__tests__" },
];

const additions: Record<string, { id: string; label: string; kind: string }> = {
  client: { id: "client", label: "src/lib/client.ts", kind: "file" },
  tests: { id: "tests", label: "src/__tests__", kind: "folder" },
};

const models: ModelOption<string>[] = [
  { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5", group: "Anthropic", icon: claude },
  { id: "gpt-6.1-sol", name: "GPT-6.1 Sol", group: "OpenAI", icon: gpt },
];

const levels: EffortLevel[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const modes = [
  { value: "ask", label: "Ask every time", description: "Approve each tool call" },
  { value: "edits", label: "Allow edits", description: "Edit files without asking" },
  { value: "full", label: "Full access", description: "Run anything without asking", danger: true },
];

const settings: SettingsEntry<string>[] = [
  { type: "toggle", id: "search", label: "Web search" },
  { type: "toggle", id: "memory", label: "Memory" },
];

const context = [
  { id: "layout", label: "src/app/layout.tsx", kind: "file" },
  { id: "auth", label: "Lines 12–40 of auth.ts", kind: "selection" },
  { id: "docs", label: "nextjs.org/docs/app/routing", kind: "url" },
];

const words = "Add a retry with backoff to the fetch client".split(" ");
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Plays back a recording instead of opening the microphone, so the example runs without a speech service.
const demoSource: DictationSource = {
  async *start(signal): AsyncGenerator<DictationEvent> {
    let heard = 0;
    for (let tick = 0; !signal.aborted; tick++) {
      const speaking = heard < words.length;
      yield { level: speaking ? 0.25 + 0.6 * Math.abs(Math.sin(tick * 1.7)) : 0.05 };
      if (speaking && tick % 5 === 4) {
        heard++;
        yield { text: words.slice(0, heard).join(" "), final: false };
      }
      await wait(80);
    }
    if (heard === 0 || signal.reason === "cancel") return;
    await wait(600);
    yield { text: words.slice(0, heard).join(" "), final: true };
  },
};

const chips = shallowRef(context);
const model = shallowRef<string | null>("claude-sonnet-5.5");
const effort = shallowRef("medium");
const mode = shallowRef("ask");
const values = shallowRef<SettingsValues>({ search: true, memory: false });
const box = shallowRef<HTMLElement>();

const remove = (id: string) => {
  chips.value = chips.value.filter((chip) => chip.id !== id);
};
const add = (id: string) => {
  const chip = additions[id];
  if (chip && !chips.value.some((current) => current.id === id)) chips.value = [...chips.value, chip];
};
// Focus goes to the prompt when the last chip is removed.
const editor = () => box.value?.querySelector<HTMLElement>('[data-slot="token-input-editor"]') ?? null;
</script>

<template>
  <div ref="box">
    <Composer aria-label="Message" :on-submit="props.onSubmit" :disabled="props.disabled">
      <ContextBar :chips="chips" :on-remove="remove" :focus-fallback="editor" />
      <ComposerInput aria-label="Prompt" :placeholder="props.placeholder" />
      <div class="flex min-w-0 flex-wrap items-center gap-1.5" style="grid-area: attach">
        <AddMenu :items="addItems" :on-action="add" />
        <ModelControl
          v-model:model="model"
          v-model:effort="effort"
          v-model:values="values"
          :models="models"
          :levels="levels"
          :settings="settings"
        />
        <ApprovalMode v-model:value="mode" :modes="modes" />
      </div>
      <Dictation :source="demoSource" />
      <ComposerSubmit />
    </Composer>
  </div>
</template>
