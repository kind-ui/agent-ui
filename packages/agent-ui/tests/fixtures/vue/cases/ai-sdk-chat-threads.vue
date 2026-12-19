<script lang="ts">
export const variants = ["basic", "many-50", "many-1000"];
</script>

<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { ChatComposer, ChatConversation, ChatThreads, useChatThreads } from "../../../../src/vue/ai-sdk-chat.js";
import { fixtureThreads } from "../../shared/ai-sdk-chat.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const { store, newId, now, init } = fixtureThreads(Number(props.variant.replace("many-", "")) || undefined);
const threads = useChatThreads({
  store,
  newId,
  now,
  chat: ({ id, messages }) => useChat<FixtureMessage>({ id, messages, ...init }),
});
</script>

<template>
  <div class="m-4 flex h-[32rem] w-[56rem] gap-3">
    <ChatThreads :threads="threads" label="Chats" now="2026-12-05" class="w-64" />
    <div class="flex min-w-0 flex-1 flex-col gap-3">
      <ChatConversation
        :key="threads.value"
        :chat="threads.chat"
        :status="threads.loading ? 'loading' : threads.error ? 'error' : 'ready'"
        :error="threads.error?.message"
        @retry="threads.open(threads.value)"
        aria-label="Chat"
        empty-title="Ask anything"
        class="min-h-0 flex-1"
      />
      <ChatComposer
        :chat="threads.chat"
        :disabled="threads.loading || threads.error !== undefined"
        aria-label="Message" placeholder="Ask anything" />
    </div>
  </div>
</template>
