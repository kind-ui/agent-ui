import { createApprovalRules } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { DefaultChatTransport, lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { ChatComposer, ChatConversation, createChat } from "@/components/ui/solid/ai-sdk-chat";

const tools = { list_branches: { always: true } };

export default function Chat() {
  const approvals = createApprovalRules();
  const chat = createChat({
    transport: new DefaultChatTransport({ body: () => ({ approvalRules: approvals.rules() }) }),
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });

  return (
    <div class="flex h-96 flex-col gap-3">
      <ChatConversation
        chat={chat}
        tools={tools}
        approvals={approvals}
        aria-label="Chat"
        emptyTitle="Ask the agent to clean up merged branches"
        class="min-h-0 flex-1"
      />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Clean up merged branches" />
    </div>
  );
}
