<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { createApprovalRules } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { ChatComposer, ChatConversation } from "@/components/ui/vue/ai-sdk-chat";

const approvals = createApprovalRules();
const chat = useChat({
  transport: new DefaultChatTransport({ body: () => ({ approvalRules: approvals.rules() }) }),
  sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
});
const tools = { list_branches: { always: true } };
</script>

<template>
  <div class="flex h-96 flex-col gap-3">
    <ChatConversation
      :chat="chat"
      :tools="tools"
      :approvals="approvals"
      aria-label="Chat"
      empty-title="Ask the agent to clean up merged branches"
      class="min-h-0 flex-1"
    />
    <ChatComposer :chat="chat" aria-label="Message" placeholder="Clean up merged branches" />
  </div>
</template>
