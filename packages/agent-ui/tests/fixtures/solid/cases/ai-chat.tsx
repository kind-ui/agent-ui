import type { JSX } from "@solidjs/web";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { createStore } from "solid-js";
import {
  ChatComposer,
  ChatConversation,
  createChat,
  type DataRenderers,
  defineToolRenderers,
  harnessTools,
} from "../../../../src/solid/ai-chat.js";
import { AI_CHAT_VARIANTS, fixtureChat, fixtureTools } from "../../shared/ai-chat.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";

const shared = fixtureTools<JSX.Element>();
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

const data: DataRenderers<FixtureMessage, JSX.Element> = {
  forecast: ({ data }) => <p data-forecast="">{`${data.city}, ${data.temperature} °C`}</p>,
};

function chat(variant: string) {
  const { handle: _handle, view, send, messages, harness: coding, ...init } = fixtureChat(variant);
  // Seeded from a store, so the chat holds proxies, which its `snapshot` unwraps before cloning (a continue,
  // `sendMessage()`, snapshots the last one) and sends to the transport.
  const [seeded] = createStore({ messages });
  const instance = createChat<FixtureMessage>({
    ...init,
    messages: seeded.messages as FixtureMessage[],
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  return { instance, view, send, coding };
}

const harness = harnessTools();

export const cases: Record<string, (params: URLSearchParams) => JSX.Element> = Object.fromEntries(
  AI_CHAT_VARIANTS.map((variant) => [
    variant,
    () => {
      const { instance, view, send, coding } = chat(variant);
      return (
        <div class="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
          <ChatConversation<FixtureMessage>
            chat={instance}
            tools={coding ? harness.tools : tools}
            dynamic={coding ? harness.dynamic : undefined}
            data={data}
            approvals={view.approvals}
            group={view.group}
            branches={view.branches}
            connection={view.connection}
            aria-label="Chat"
            emptyTitle="Ask anything"
            class="min-h-0 flex-1"
          />
          <ChatComposer chat={instance} {...send} aria-label="Message" placeholder="Ask anything" />
        </div>
      );
    },
  ]),
);
