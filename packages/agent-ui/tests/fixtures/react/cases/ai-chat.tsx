import { useChat } from "@ai-sdk/react";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { useEffect, useState } from "react";
import { ChatComposer, ChatConversation } from "../../../../src/react/ai-chat.js";
import { AI_CHAT_VARIANTS, fixtureChat } from "../../shared/ai-chat.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";
import { expose } from "../../shared/expose.js";

function Chat({ variant }: { variant: string }) {
  const [{ handle, view, ...init }] = useState(() => fixtureChat(variant));
  // StrictMode makes a second agent it throws away, which exposed itself last.
  useEffect(() => expose({ kindAiChat: handle }), [handle]);
  const chat = useChat<FixtureMessage>({
    ...init,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  return (
    <div className="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
      <ChatConversation
        chat={chat}
        tools={view.tools}
        approvals={view.approvals}
        aria-label="Chat"
        emptyTitle="Ask anything"
        className="min-h-0 flex-1"
      />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Ask anything" />
    </div>
  );
}

export const cases = Object.fromEntries(
  AI_CHAT_VARIANTS.map((variant) => [variant, () => <Chat variant={variant} />]),
);
