<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { ChatComposer, ChatConversation } from "@/components/ui/vue/ai-sdk-chat";

const chat = useChat({ experimental_queue: true });

const steer = async (text: string, { id }: { id: string }) => {
  const response = await fetch("/api/chat/steer", {
    method: "POST",
    body: JSON.stringify({ chatId: chat.id.value, id, text }),
  });
  if (!response.ok) throw new Error("The turn ended before the steer arrived");
};
</script>

<template>
  <div class="flex h-96 flex-col gap-3">
    <ChatConversation :chat="chat" aria-label="Chat" empty-title="Ask anything" class="min-h-0 flex-1" />
    <ChatComposer :chat="chat" queue :steer="steer" aria-label="Message" placeholder="Ask anything" />
  </div>
</template>
