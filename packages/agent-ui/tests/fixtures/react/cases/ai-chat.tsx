import { useChat } from "@ai-sdk/react";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { type ReactNode, useEffect, useState } from "react";
import {
  ChatComposer,
  ChatConversation,
  type DataRenderers,
  defineToolRenderers,
  harnessTools,
} from "../../../../src/react/ai-chat.js";
import { AI_CHAT_VARIANTS, fixtureChat, fixtureTools } from "../../shared/ai-chat.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";
import { expose } from "../../shared/expose.js";

const shared = fixtureTools<ReactNode>();
const tools = defineToolRenderers<FixtureMessage>()({
  ...shared,
  get_weather: {
    ...shared.get_weather,
    output: ({ output }) => output && <p data-weather="">{`${output.sky}, ${output.temperature} °C`}</p>,
  },
  lookup_user: {
    render: ({ input, output }) => (
      <p data-user-card="">{output ? output.name : `Looking up ${input.email ?? ""}`}</p>
    ),
  },
  pick_color: {
    render: ({ output, answer }) =>
      output ? (
        <p data-color="">{`Picked ${output.color}`}</p>
      ) : (
        <button type="button" onClick={() => void answer({ color: "teal" })}>
          Pick teal
        </button>
      ),
  },
});

const harness = harnessTools();

const data: DataRenderers<FixtureMessage, ReactNode> = {
  forecast: ({ data }) => <p data-forecast="">{`${data.city}, ${data.temperature} °C`}</p>,
};

function Chat({ variant }: { variant: string }) {
  const [{ handle, view, send, harness: coding, ...init }] = useState(() => fixtureChat(variant));
  // StrictMode makes a second agent it throws away, which exposed itself last.
  useEffect(
    () => expose({ kindAiChat: handle, ...(handle.resume && { kindResume: handle.resume }) }),
    [handle],
  );
  const chat = useChat<FixtureMessage>({
    ...init,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  return (
    <div className="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
      <ChatConversation<FixtureMessage>
        chat={chat}
        tools={coding ? harness.tools : tools}
        dynamic={coding ? harness.dynamic : undefined}
        data={data}
        approvals={view.approvals}
        group={view.group}
        branches={view.branches}
        connection={view.connection}
        aria-label="Chat"
        emptyTitle="Ask anything"
        className="min-h-0 flex-1"
      />
      <ChatComposer chat={chat} {...send} aria-label="Message" placeholder="Ask anything" />
    </div>
  );
}

export const cases = Object.fromEntries(
  AI_CHAT_VARIANTS.map((variant) => [variant, () => <Chat variant={variant} />]),
);
