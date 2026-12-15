"use client";
import { useChat } from "@ai-sdk/react";
import { ChatComposer, ChatConversation } from "@/components/ui/ai-sdk-chat";

export default function Chat() {
  const chat = useChat({ experimental_queue: true });

  const steer = async (text: string, { id }: { id: string }) => {
    const response = await fetch("/api/chat/steer", {
      method: "POST",
      body: JSON.stringify({ chatId: chat.id, id, text }),
    });
    if (!response.ok) throw new Error("The turn ended before the steer arrived");
  };

  return (
    <div className="flex h-96 flex-col gap-3">
      <ChatConversation chat={chat} aria-label="Chat" emptyTitle="Ask anything" className="min-h-0 flex-1" />
      <ChatComposer chat={chat} queue steer={steer} aria-label="Message" placeholder="Ask anything" />
    </div>
  );
}
