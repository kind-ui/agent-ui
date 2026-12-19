import type { JSX } from "@solidjs/web";
import {
  ChatComposer,
  ChatConversation,
  ChatThreads,
  createChat,
  useChatThreads,
} from "../../../../src/solid/ai-sdk-chat.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";
import { fixtureThreads } from "../../shared/ai-sdk-chat.js";

function Threads(props: { size?: number }) {
  const { store, newId, now, init } = fixtureThreads(props.size);
  const threads = useChatThreads({
    store,
    newId,
    now,
    chat: ({ id, messages }) => createChat<FixtureMessage>({ id, messages, ...init }),
  });
  return (
    <div class="m-4 flex h-[32rem] w-[56rem] gap-3">
      <ChatThreads threads={threads} label="Chats" now="2026-12-05" class="w-64" />
      <div class="flex min-w-0 flex-1 flex-col gap-3">
        <ChatConversation
          chat={threads.chat}
          status={threads.loading ? "loading" : threads.error ? "error" : "ready"}
          error={threads.error?.message}
          onRetry={() => threads.open(threads.value)}
          aria-label="Chat"
          emptyTitle="Ask anything"
          class="min-h-0 flex-1"
        />
        <ChatComposer
          chat={threads.chat}
          disabled={threads.loading || threads.error !== undefined}
          aria-label="Message"
          placeholder="Ask anything"
        />
      </div>
    </div>
  );
}

export const cases: Record<string, (params: URLSearchParams) => JSX.Element> = {
  basic: () => <Threads />,
  "many-50": () => <Threads size={50} />,
  "many-1000": () => <Threads size={1000} />,
};
