<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { ChatComposer, ChatConversation, createChatConnection } from "@/components/ui/vue/ai-sdk-chat";

// One connection per chat, made before its transport, which fetches through it.
const connection = createChatConnection({
  // Stop cancels the run on the server; without it, Stop only disconnects.
  stop: ({ chatId, message }) =>
    fetch(`/api/chat/${encodeURIComponent(chatId)}/stop`, {
      method: "POST",
      body: JSON.stringify({ message }),
    }),
});
const chat = useChat({ transport: new WorkflowChatTransport({ api: "/api/chat", fetch: connection.fetch }) });
</script>

<template>
  <div class="flex h-96 flex-col gap-3">
    <ChatConversation
      :chat="chat"
      :connection="connection"
      aria-label="Chat"
      empty-title="Ask anything"
      class="min-h-0 flex-1"
    />
    <ChatComposer :chat="chat" aria-label="Message" placeholder="Ask anything" />
  </div>
</template>
