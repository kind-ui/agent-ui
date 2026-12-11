"use client";
import { useChat } from "@ai-sdk/react";
import { ChatComposer, ChatConversation } from "@/components/ui/ai-chat";

const STARTERS = ["Explain how streaming works", "Write a haiku about tests"];

export default function Chat() {
  const chat = useChat();

  return (
    <div className="flex h-96 flex-col gap-3">
      <ChatConversation chat={chat} aria-label="Chat" starters={STARTERS} className="min-h-0 flex-1" />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Ask anything" contextSize={128_000} />
    </div>
  );
}
