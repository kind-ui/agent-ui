<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { createTurnSettings } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { DefaultChatTransport } from "ai";
import { ChatComposer, ChatConversation } from "@/components/ui/vue/ai-chat";

const STARTERS = ["Explain how streaming works", "Write a haiku about tests"];
const MODELS = [
  { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5" },
  { id: "claude-opus-5.5", name: "Claude Opus 5.5" },
  { id: "gpt-6.2-sol", name: "GPT-6.2 Sol" },
];
const LEVELS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

// What the person picks in the composer, sent with each request. A change during a turn waits for the next message.
const settings = createTurnSettings({ model: "claude-sonnet-5.5", effort: "medium", mode: "ask" });
const chat = useChat({
  transport: new DefaultChatTransport({
    prepareSendMessagesRequest: ({ id, messages, body }) => ({
      body: { ...body, id, messages, settings: settings.forRequest(id, messages) },
    }),
  }),
});
</script>

<template>
  <div class="flex h-96 flex-col gap-3">
    <ChatConversation :chat="chat" aria-label="Chat" :starters="STARTERS" class="min-h-0 flex-1" />
    <ChatComposer
      :chat="chat"
      aria-label="Message"
      placeholder="Ask anything"
      :context-size="128000"
      :settings="settings"
      :models="MODELS"
      :levels="LEVELS"
      approval-mode
    />
  </div>
</template>
