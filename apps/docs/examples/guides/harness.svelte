<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { ChatComposer, ChatConversation, harnessTools } from "@/components/ui/svelte/ai-sdk-chat/index.js";

  const chat = new Chat({});
  const coding = harnessTools();
</script>

<div class="flex h-[32rem] flex-col gap-3">
  <ChatConversation {chat} {...coding} group aria-label="Chat" emptyTitle="Ask the agent" class="min-h-0 flex-1" />
  <ChatComposer {chat} aria-label="Message" placeholder="Fix the sign in bug" />
</div>
