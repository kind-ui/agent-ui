import { ChatComposer, ChatConversation, createChat } from "../components/ui/solid/ai-sdk-chat.js";

export default function AiChatItem() {
  const chat = createChat();
  return (
    <div class="flex h-60 flex-col gap-3">
      <ChatConversation chat={chat} aria-label="Chat" emptyTitle="Ask anything" class="min-h-0 flex-1" />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Ask anything" />
    </div>
  );
}
