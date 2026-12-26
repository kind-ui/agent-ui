import type { ChatViewMessage } from "@kind-ui/agent-ui/adapters/ai-sdk";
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
} from "../../../../src/solid/ai-sdk-chat.js";
import { ApprovalMode } from "../../../../src/solid/approval-mode.js";
import { ContextBar } from "../../../../src/solid/context-bar.js";
import { KindToolbarButton } from "../../../../src/solid/internal/toolbar.js";
import type { MarkdownComponents } from "../../../../src/solid/markdown.js";
import { ModelControl } from "../../../../src/solid/model-control.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";
import { AI_CHAT_VARIANTS, fixtureChat, fixtureTools } from "../../shared/ai-sdk-chat.js";

const shared = fixtureTools<JSX.Element>();
const tools = defineToolRenderers<FixtureMessage>()({
  ...shared,
  get_weather: {
    ...shared.get_weather,
    output: ({ output }) => output && <p data-weather="">{`${output.sky}, ${output.temperature} °C`}</p>,
    artifact: ({ output }) => output && <p data-weather-card="">{`Forecast card: ${output.city}`}</p>,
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
  const { handle: _handle, view, send, controls, messages, harness: coding, ...init } = fixtureChat(variant);
  // Seeded from a store, so the chat holds proxies, which its `snapshot` unwraps before cloning (a continue,
  // `sendMessage()`, snapshots the last one) and sends to the transport.
  const [seeded] = createStore({ messages });
  const instance = createChat<FixtureMessage>({
    ...init,
    messages: seeded.messages as FixtureMessage[],
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  return { instance, view, send, controls, coding };
}

const harness = harnessTools();
const hostComponents: MarkdownComponents = { inlineCode: (props) => <kbd>{props.code}</kbd> };

// The `defaults` variant's additions.
const shareAction = () => <KindToolbarButton aria-label="Share" />;
const footer = (message: ChatViewMessage) =>
  message.role === "assistant" ? <p data-message-footer="">{`Footer of ${message.id}`}</p> : null;

export const cases: Record<string, (params: URLSearchParams) => JSX.Element> = Object.fromEntries(
  AI_CHAT_VARIANTS.map((variant) => [
    variant,
    () => {
      const { instance, view, send, controls, coding } = chat(variant);
      return (
        // `defaults` is wide, to show the reading width.
        <div
          class={`m-4 flex h-[32rem] flex-col gap-3 ${view.starters ? "w-[min(64rem,calc(100vw-2rem))]" : "w-[36rem]"}`}
        >
          <ChatConversation<FixtureMessage>
            announceActivity={variant === "activity"}
            chat={instance}
            tools={coding ? harness.tools : tools}
            dynamic={coding ? harness.dynamic : undefined}
            data={data}
            approvals={view.approvals}
            group={view.group}
            branches={view.branches}
            virtualize={view.virtualize}
            search={view.search}
            usage={coding ? harness.usage : view.usage}
            extensions={view.extensions}
            markdownComponents={view.extensions && hostComponents}
            connection={view.connection}
            lastSeenId={view.lastSeenId}
            minimap={view.minimap}
            rewind={view.rewind}
            onLoadEarlier={view.beginning ? () => {} : undefined}
            hasEarlier={!view.beginning}
            changes={view.changes}
            actionsVisibility={view.actionsVisibility}
            followUps={view.followUps}
            readAloud={view.readAloud}
            aria-label="Chat"
            {...(view.starters
              ? {
                  starters: view.starters,
                  onFeedback: view.onFeedback,
                  messageActions: shareAction,
                  messageFooter: footer,
                  header: <h2 data-chat-title="">Sign in fix</h2>,
                }
              : { emptyTitle: "Ask anything" })}
            class="min-h-0 flex-1"
          />
          <ChatComposer
            chat={instance}
            {...send}
            aria-label="Message"
            placeholder="Ask anything"
            // `composer`: an empty Context Bar above the prompt, and the host's Model Control and Approval Mode beside Attach.
            above={variant === "composer" ? <ContextBar label="Attached context" chips={[]} /> : undefined}
            controls={
              variant === "composer" ? (
                <>
                  <ModelControl
                    models={controls.models}
                    levels={controls.levels}
                    defaultModel={controls.initial.model}
                    defaultEffort={controls.initial.effort}
                    onModelChange={controls.change("model")}
                    onEffortChange={controls.change("effort")}
                  />
                  <ApprovalMode
                    defaultValue={controls.initial.mode}
                    onValueChange={controls.change("mode")}
                  />
                </>
              ) : undefined
            }
          />
        </div>
      );
    },
  ]),
);
