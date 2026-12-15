"use client";
import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { useState } from "react";
import { ChatComposer, ChatConversation, createChatConnection } from "@/components/ui/ai-sdk-chat";

export default function Chat() {
  // One connection per chat, made before its transport, which fetches through it.
  const [{ connection, transport }] = useState(() => {
    const connection = createChatConnection({
      // Stop cancels the run on the server; without it, Stop only disconnects.
      stop: ({ chatId, message }) =>
        fetch(`/api/chat/${encodeURIComponent(chatId)}/stop`, {
          method: "POST",
          body: JSON.stringify({ message }),
        }),
    });
    const transport = new WorkflowChatTransport({ api: "/api/chat", fetch: connection.fetch });
    return { connection, transport };
  });
  const chat = useChat({ transport });

  return (
    <div className="flex h-96 flex-col gap-3">
      <ChatConversation
        chat={chat}
        connection={connection}
        aria-label="Chat"
        emptyTitle="Ask anything"
        className="min-h-0 flex-1"
      />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Ask anything" />
    </div>
  );
}
