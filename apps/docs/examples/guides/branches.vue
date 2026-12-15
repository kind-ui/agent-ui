<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { ChatComposer, ChatConversation } from "@/components/ui/vue/ai-sdk-chat";

const chat = useChat();
</script>

<template>
  <div class="flex h-96 flex-col gap-3">
    <ChatConversation
      :chat="chat"
      :branches="true"
      aria-label="Chat"
      empty-title="Ask anything"
      class="min-h-0 flex-1"
    />
    <ChatComposer :chat="chat" aria-label="Message" placeholder="Ask anything" />
  </div>
</template>
