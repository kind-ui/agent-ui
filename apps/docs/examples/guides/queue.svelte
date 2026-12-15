<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { ChatComposer, ChatConversation } from "@/components/ui/svelte/ai-sdk-chat/index.js";

  const chat = new Chat({ experimental_queue: true });

  const steer = async (text: string, { id }: { id: string }) => {
    const response = await fetch("/api/chat/steer", {
      method: "POST",
      body: JSON.stringify({ chatId: chat.id, id, text }),
    });
    if (!response.ok) throw new Error("The turn ended before the steer arrived");
  };
</script>

<div class="flex h-96 flex-col gap-3">
  <ChatConversation {chat} aria-label="Chat" emptyTitle="Ask anything" class="min-h-0 flex-1" />
  <ChatComposer {chat} queue {steer} aria-label="Message" placeholder="Ask anything" />
</div>
