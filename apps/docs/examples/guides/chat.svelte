<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { ChatComposer, ChatConversation } from "@/components/ui/svelte/ai-chat/index.js";

  const chat = new Chat({});
  const STARTERS = ["Explain how streaming works", "Write a haiku about tests"];
</script>

<div class="flex h-96 flex-col gap-3">
  <ChatConversation {chat} aria-label="Chat" starters={STARTERS} class="min-h-0 flex-1" />
  <ChatComposer {chat} aria-label="Message" placeholder="Ask anything" contextSize={128_000} />
</div>
