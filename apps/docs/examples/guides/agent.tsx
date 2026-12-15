"use client";
import { useChat } from "@ai-sdk/react";
import { createApprovalRules } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { ChatComposer, ChatConversation } from "@/components/ui/ai-sdk-chat";

const approvals = createApprovalRules();
const transport = new DefaultChatTransport({ body: () => ({ approvalRules: approvals.rules() }) });
const tools = { list_branches: { always: true } };

export default function Chat() {
  const chat = useChat({
    transport,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });

  return (
    <div className="flex h-96 flex-col gap-3">
      <ChatConversation
        chat={chat}
        tools={tools}
        approvals={approvals}
        aria-label="Chat"
        emptyTitle="Ask the agent to clean up merged branches"
        className="min-h-0 flex-1"
      />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Clean up merged branches" />
    </div>
  );
}
