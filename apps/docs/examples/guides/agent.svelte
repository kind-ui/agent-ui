<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { createApprovalRules } from "@kind-ui/agent-ui/adapters/ai-sdk";
  import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
  import { ChatComposer, ChatConversation } from "@/components/ui/svelte/ai-sdk-chat/index.js";

  const approvals = createApprovalRules();
  const chat = new Chat({
    transport: new DefaultChatTransport({ body: () => ({ approvalRules: approvals.rules() }) }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  const tools = { list_branches: { always: true } };
</script>

<div class="flex h-96 flex-col gap-3">
  <ChatConversation
    {chat}
    {tools}
    {approvals}
    aria-label="Chat"
    emptyTitle="Ask the agent to clean up merged branches"
    class="min-h-0 flex-1"
  />
  <ChatComposer {chat} aria-label="Message" placeholder="Clean up merged branches" />
</div>
