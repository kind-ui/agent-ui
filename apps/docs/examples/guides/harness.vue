<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { ChatComposer, ChatConversation, harnessTools } from "@/components/ui/vue/ai-sdk-chat";

const chat = useChat();
const coding = harnessTools();
</script>

<template>
  <div class="flex h-[32rem] flex-col gap-3">
    <ChatConversation
      :chat="chat"
      v-bind="coding"
      group
      aria-label="Chat"
      empty-title="Ask the agent"
      class="min-h-0 flex-1"
    />
    <ChatComposer :chat="chat" aria-label="Message" placeholder="Fix the sign in bug" />
  </div>
</template>
