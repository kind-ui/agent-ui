<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
  import {
    ChatComposer,
    ChatConversation,
    type ChatStore,
    ChatThreads,
    useChatThreads,
  } from "@/components/ui/svelte/ai-sdk-chat/index.js";

  const request = (path: string, init?: RequestInit) =>
    fetch(path, init).then((response) =>
      response.ok ? response.json() : Promise.reject(new Error(response.statusText)),
    );

  // Your routes over your store: a file per chat, a database, or Upstash's `createChatHistory`.
  const store: ChatStore = {
    list: () => request("/api/chats"),
    load: (id) => request(`/api/chats/${id}`),
    rename: (id, title) => request(`/api/chats/${id}`, { method: "PATCH", body: JSON.stringify({ title }) }),
    remove: (id) => request(`/api/chats/${id}`, { method: "DELETE" }),
  };

  const threads = useChatThreads({
    store,
    chat: ({ id, messages }) =>
      new Chat({ id, messages, sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses }),
  });
</script>

<div class="flex h-[28rem] flex-col gap-3 sm:flex-row">
  <ChatThreads {threads} label="Chats" class="h-48 shrink-0 sm:h-auto sm:w-56" />
  <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
    {#key threads.value}
      <ChatConversation
        chat={threads.chat}
        status={threads.loading ? "loading" : threads.error ? "error" : "ready"}
        error={threads.error?.message}
        onRetry={() => threads.open(threads.value)}
        aria-label="Chat"
        emptyTitle="Ask anything"
        class="min-h-0 flex-1"
      />
    {/key}
    <ChatComposer
      chat={threads.chat}
      disabled={threads.loading || threads.error !== undefined}
      aria-label="Message" placeholder="Ask anything" />
  </div>
</div>
