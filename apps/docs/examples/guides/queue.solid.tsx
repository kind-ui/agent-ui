import { ChatComposer, ChatConversation, createChat } from "@/components/ui/solid/ai-sdk-chat";

export default function Chat() {
  const chat = createChat({ experimental_queue: true });

  const steer = async (text: string, { id }: { id: string }) => {
    const response = await fetch("/api/chat/steer", {
      method: "POST",
      body: JSON.stringify({ chatId: chat.id, id, text }),
    });
    if (!response.ok) throw new Error("The turn ended before the steer arrived");
  };

  return (
    <div class="flex h-96 flex-col gap-3">
      <ChatConversation chat={chat} aria-label="Chat" emptyTitle="Ask anything" class="min-h-0 flex-1" />
      <ChatComposer chat={chat} queue steer={steer} aria-label="Message" placeholder="Ask anything" />
    </div>
  );
}
