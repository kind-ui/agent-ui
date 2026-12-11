import { ChatComposer, ChatConversation, createChat } from "@/components/ui/solid/ai-chat";

const STARTERS = ["Explain how streaming works", "Write a haiku about tests"];

export default function Chat() {
  const chat = createChat();

  return (
    <div class="flex h-96 flex-col gap-3">
      <ChatConversation chat={chat} aria-label="Chat" starters={STARTERS} class="min-h-0 flex-1" />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Ask anything" contextSize={128_000} />
    </div>
  );
}
