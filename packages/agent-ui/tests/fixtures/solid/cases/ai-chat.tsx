import type { JSX } from "@solidjs/web";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { createStore } from "solid-js";
import { ChatComposer, ChatConversation, createChat } from "../../../../src/solid/ai-chat.js";
import { AI_CHAT_VARIANTS, fixtureChat } from "../../shared/ai-chat.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";

function chat(variant: string) {
  const { handle: _handle, messages, ...init } = fixtureChat(variant);
  // Seeded from a store, so the chat holds proxies, which its `snapshot` unwraps before cloning (a continue,
  // `sendMessage()`, snapshots the last one) and sends to the transport.
  const [seeded] = createStore({ messages });
  return createChat<FixtureMessage>({
    ...init,
    messages: seeded.messages as FixtureMessage[],
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
}

export const cases: Record<string, (params: URLSearchParams) => JSX.Element> = Object.fromEntries(
  AI_CHAT_VARIANTS.map((variant) => [
    variant,
    () => {
      const instance = chat(variant);
      return (
        <div class="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
          <ChatConversation
            chat={instance}
            aria-label="Chat"
            emptyTitle="Ask anything"
            class="min-h-0 flex-1"
          />
          <ChatComposer chat={instance} aria-label="Message" placeholder="Ask anything" />
        </div>
      );
    },
  ]),
);
