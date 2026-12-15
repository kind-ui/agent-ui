"use client";
import { useChat } from "@ai-sdk/react";
import { ChatComposer, ChatConversation, harnessTools } from "@/components/ui/ai-sdk-chat";

const coding = harnessTools();

export default function Chat() {
  const chat = useChat();

  return (
    <div className="flex h-[32rem] flex-col gap-3">
      <ChatConversation
        chat={chat}
        {...coding}
        group
        aria-label="Chat"
        emptyTitle="Ask the agent"
        className="min-h-0 flex-1"
      />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Fix the sign in bug" />
    </div>
  );
}
