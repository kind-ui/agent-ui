<script lang="ts">
import { AI_CHAT_VARIANTS } from "../../shared/ai-chat.js";

export const variants = AI_CHAT_VARIANTS;
</script>

<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { ChatComposer, ChatConversation } from "../../../../src/vue/ai-chat.js";
import { fixtureChat } from "../../shared/ai-chat.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const { handle: _, view, ...init } = fixtureChat(props.variant);
const chat = useChat<FixtureMessage>({
  ...init,
  sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
});
</script>

<template>
  <div class="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
    <ChatConversation
      :chat="chat"
      :tools="view.tools"
      :approvals="view.approvals"
      aria-label="Chat"
      empty-title="Ask anything"
      class="min-h-0 flex-1"
    />
    <ChatComposer :chat="chat" aria-label="Message" placeholder="Ask anything" />
  </div>
</template>
