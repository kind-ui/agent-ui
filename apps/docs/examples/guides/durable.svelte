<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
  import {
    ChatComposer,
    ChatConversation,
    createChatConnection,
  } from "@/components/ui/svelte/ai-sdk-chat/index.js";

  // One connection per chat, made before its transport, which fetches through it.
  const connection = createChatConnection({
    // Stop cancels the run on the server; without it, Stop only disconnects.
    stop: ({ chatId, message }) =>
      fetch(`/api/chat/${encodeURIComponent(chatId)}/stop`, {
        method: "POST",
        body: JSON.stringify({ message }),
      }),
  });
  const chat = new Chat({ transport: new WorkflowChatTransport({ api: "/api/chat", fetch: connection.fetch }) });
</script>

<div class="flex h-96 flex-col gap-3">
  <ChatConversation {chat} {connection} aria-label="Chat" emptyTitle="Ask anything" class="min-h-0 flex-1" />
  <ChatComposer {chat} aria-label="Message" placeholder="Ask anything" />
</div>
