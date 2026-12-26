<script lang="ts">
import { AI_CHAT_VARIANTS } from "../../shared/ai-sdk-chat.js";

export const variants = AI_CHAT_VARIANTS;
</script>

<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { type FunctionalComponent, h, type VNodeChild } from "vue";
import type { MarkdownInlineCodeProps } from "../../../../src/vue/markdown.js";
import {
  ChatComposer,
  ChatConversation,
  type DataRenderers,
  defineToolRenderers,
  harnessTools,
  type ToolRenderers,
} from "../../../../src/vue/ai-sdk-chat.js";
import { ApprovalMode } from "../../../../src/vue/approval-mode.js";
import { ContextBar } from "../../../../src/vue/context-bar.js";
import { ModelControl } from "../../../../src/vue/model-control.js";
import { KindToolbarButton } from "../../../../src/vue/internal/toolbar.js";
import { fixtureChat, fixtureTools } from "../../shared/ai-sdk-chat.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const { handle: _, view, send, controls, harness: coding, ...init } = fixtureChat(props.variant);
const harness = harnessTools();
const HostKeys: FunctionalComponent<MarkdownInlineCodeProps> = ({ code }) => h("kbd", code);
HostKeys.props = ["code", "linked"];
const hostComponents = { inlineCode: HostKeys };
const shared = fixtureTools<VNodeChild>();
const tools = defineToolRenderers<FixtureMessage>()({
  ...shared,
  get_weather: {
    ...shared.get_weather,
    output: ({ output }) => output && h("p", { "data-weather": "" }, `${output.sky}, ${output.temperature} °C`),
    artifact: ({ output }) => output && h("p", { "data-weather-card": "" }, `Forecast card: ${output.city}`),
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
  <!-- `defaults` is wide, to show the reading width. -->
  <div
    class="m-4 flex h-[32rem] flex-col gap-3"
    :class="view.starters ? 'w-[min(64rem,calc(100vw-2rem))]' : 'w-[36rem]'"
  >
    <ChatConversation
      v-if="view.starters"
      :chat="chat"
      :tools="shownTools"
      :data="data"
      :approvals="view.approvals"
      :connection="view.connection"
      :changes="view.changes"
      :actions-visibility="view.actionsVisibility"
      :follow-ups="view.followUps"
      :read-aloud="view.readAloud"
      :starters="view.starters"
      aria-label="Chat"
      class="min-h-0 flex-1"
      @feedback="view.onFeedback"
    >
      <template #header><h2 data-chat-title>Sign in fix</h2></template>
      <template #message-actions><KindToolbarButton aria-label="Share" /></template>
      <template #message-footer="{ message }">
        <p v-if="message.role === 'assistant'" data-message-footer>{{ `Footer of ${message.id}` }}</p>
      </template>
    </ChatConversation>
    <ChatConversation
      v-else
      :announce-activity="variant === 'activity'"
      :chat="chat"
      :tools="shownTools"
      :dynamic="coding ? harness.dynamic : undefined"
      :data="data"
      :approvals="view.approvals"
      :group="view.group"
      :branches="view.branches"
      :virtualize="view.virtualize"
      :search="view.search"
      :usage="coding ? harness.usage : view.usage"
      :extensions="view.extensions"
      :markdown-components="view.extensions && hostComponents"
      :connection="view.connection"
      :last-seen-id="view.lastSeenId"
      :minimap="view.minimap"
      :rewind="view.rewind"
      :on-load-earlier="view.beginning ? () => {} : undefined"
      :has-earlier="!view.beginning"
      :changes="view.changes"
      :actions-visibility="view.actionsVisibility"
      :follow-ups="view.followUps"
      :read-aloud="view.readAloud"
      aria-label="Chat"
      empty-title="Ask anything"
      class="min-h-0 flex-1"
    />
    <ChatComposer :chat="chat" v-bind="send" aria-label="Message" placeholder="Ask anything">
      <template v-if="variant === 'composer'" #above><ContextBar label="Attached context" :chips="[]" /></template>
      <template v-if="variant === 'composer'" #controls>
        <ModelControl
          :models="controls.models"
          :levels="controls.levels"
          :default-model="controls.initial.model"
          :default-effort="controls.initial.effort"
          @model-change="controls.change('model')($event)"
          @effort-change="controls.change('effort')($event)"
        />
        <ApprovalMode :default-value="controls.initial.mode" @value-change="controls.change('mode')($event)" />
      </template>
    </ChatComposer>
  </div>
</template>
