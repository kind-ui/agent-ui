import { Chat, useChat } from "@ai-sdk/react";
import { useEffect, useState } from "react";
import {
  ChatComposer,
  ChatConversation,
  ChatThreads,
  useChatThreads,
} from "../../../../src/react/ai-sdk-chat.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";
import { fixtureThreads } from "../../shared/ai-sdk-chat.js";
import { expose } from "../../shared/expose.js";

function Threads({ size }: { size?: number }) {
  const [{ store, newId, now, init, handle, loads }] = useState(() => fixtureThreads(size));
  useEffect(() => expose({ kindAiChat: handle, kindThreads: loads }), [handle, loads]);
  const threads = useChatThreads<FixtureMessage, Chat<FixtureMessage>>({
    store,
    newId,
    now,
    chat: ({ id, messages }) => new Chat<FixtureMessage>({ id, messages, ...init }),
  });
  const chat = useChat({ chat: threads.chat });
  return (
    <div className="m-4 flex h-[32rem] w-[56rem] gap-3">
      <ChatThreads threads={threads} label="Chats" now="2026-12-05" className="w-64" />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <ChatConversation
          key={threads.value}
          chat={chat}
          status={threads.loading ? "loading" : threads.error ? "error" : "ready"}
          error={threads.error?.message}
          onRetry={() => threads.open(threads.value)}
          aria-label="Chat"
          emptyTitle="Ask anything"
          className="min-h-0 flex-1"
        />
        <ChatComposer
          chat={chat}
          disabled={threads.loading || threads.error !== undefined}
          aria-label="Message"
          placeholder="Ask anything"
        />
      </div>
    </div>
  );
}

export const cases = {
  basic: () => <Threads />,
  "many-50": () => <Threads size={50} />,
  "many-1000": () => <Threads size={1000} />,
};
