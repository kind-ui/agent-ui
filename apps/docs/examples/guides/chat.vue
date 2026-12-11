<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { ChatComposer, ChatConversation } from "@/components/ui/vue/ai-chat";

const chat = useChat();
const STARTERS = ["Explain how streaming works", "Write a haiku about tests"];
</script>

<template>
  <div class="flex h-96 flex-col gap-3">
    <ChatConversation :chat="chat" aria-label="Chat" :starters="STARTERS" class="min-h-0 flex-1" />
    <ChatComposer :chat="chat" aria-label="Message" placeholder="Ask anything" :context-size="128000" />
  </div>
</template>
