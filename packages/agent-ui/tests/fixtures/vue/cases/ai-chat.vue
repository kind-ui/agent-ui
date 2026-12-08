<script lang="ts">
import { AI_CHAT_VARIANTS } from "../../shared/ai-chat.js";

export const variants = AI_CHAT_VARIANTS;
</script>

<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { h, type VNodeChild } from "vue";
import {
  ChatComposer,
  ChatConversation,
  type DataRenderers,
  defineToolRenderers,
  harnessTools,
  type ToolRenderers,
} from "../../../../src/vue/ai-chat.js";
import { fixtureChat, fixtureTools } from "../../shared/ai-chat.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const { handle: _, view, send, harness: coding, ...init } = fixtureChat(props.variant);
const harness = harnessTools();
const shared = fixtureTools<VNodeChild>();
const tools = defineToolRenderers<FixtureMessage>()({
  ...shared,
  get_weather: {
    ...shared.get_weather,
    output: ({ output }) => output && h("p", { "data-weather": "" }, `${output.sky}, ${output.temperature} °C`),
  },
  lookup_user: {
    render: ({ input, output }) =>
      h("p", { "data-user-card": "" }, output ? output.name : `Looking up ${input.email ?? ""}`),
  },
  pick_color: {
    render: ({ output, answer }) =>
      output
        ? h("p", { "data-color": "" }, `Picked ${output.color}`)
        : h("button", { type: "button", onClick: () => void answer({ color: "teal" }) }, "Pick teal"),
  },
});
const data: DataRenderers<FixtureMessage, VNodeChild> = {
  forecast: ({ data }) => h("p", { "data-forecast": "" }, `${data.city}, ${data.temperature} °C`),
};
const shownTools: ToolRenderers<FixtureMessage, VNodeChild> = coding ? harness.tools : tools;
const chat = useChat<FixtureMessage>({
  ...init,
  sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
});
</script>

<template>
  <div class="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
    <ChatConversation
      :chat="chat"
      :tools="shownTools"
      :dynamic="coding ? harness.dynamic : undefined"
      :data="data"
      :approvals="view.approvals"
      :group="view.group"
      :branches="view.branches"
      :connection="view.connection"
      aria-label="Chat"
      empty-title="Ask anything"
      class="min-h-0 flex-1"
    />
    <ChatComposer :chat="chat" v-bind="send" aria-label="Message" placeholder="Ask anything" />
  </div>
</template>
