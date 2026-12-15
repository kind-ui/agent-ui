<script lang="ts">
  import type { ChatLike } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { ChatComposer, ChatConversation } from "../components/ui/svelte/ai-sdk-chat/index.js";

  // A chat that already holds one exchange and sends nothing while it renders.
  const chat: ChatLike = {
    id: "consumer",
    messages: [
      { id: "u1", role: "user", parts: [{ type: "text", text: "How do I retry a request?" }] },
      { id: "a1", role: "assistant", parts: [{ type: "text", text: "Retry with backoff.", state: "done" }] },
    ],
    status: "ready",
    error: undefined,
    sendMessage: async () => {},
    regenerate: async () => {},
    stop: async () => {},
    addToolApprovalResponse: () => {},
  };
</script>

<ChatConversation {chat} aria-label="Chat" class="h-48" />
<ChatComposer {chat} aria-label="Message" placeholder="Ask anything" />
