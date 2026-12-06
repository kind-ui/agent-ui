import { ChatComposer, ChatConversation, createChat, harnessTools } from "@/components/ui/solid/ai-chat";

const coding = harnessTools();

export default function Chat() {
  const chat = createChat();

  return (
    <div class="flex h-[32rem] flex-col gap-3">
      <ChatConversation
        chat={chat}
        tools={coding.tools}
        dynamic={coding.dynamic}
        aria-label="Chat"
        emptyTitle="Ask the agent"
        class="min-h-0 flex-1"
      />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Fix the sign in bug" />
    </div>
  );
}
