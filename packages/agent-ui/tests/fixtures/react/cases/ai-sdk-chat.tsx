import { type UseChatHelpers, useChat } from "@ai-sdk/react";
import type { ChatViewMessage } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { type SurfaceData, surfaceState } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui";
import { basicCatalog } from "@kind-ui/agent-ui/experimental/genui";
import { kindCatalog, kindReaders } from "@kind-ui/agent-ui/experimental/genui/kind";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import {
  ChatComposer,
  ChatConversation,
  type DataRenderers,
  defineToolRenderers,
  harnessTools,
} from "../../../../src/react/ai-sdk-chat.js";
import { ApprovalMode } from "../../../../src/react/approval-mode.js";
import { ContextBar } from "../../../../src/react/context-bar.js";
import { basicBlocks } from "../../../../src/react/genui/blocks.basic.js";
import { kindBlocks } from "../../../../src/react/genui/blocks.kind.js";
import { Surface } from "../../../../src/react/genui/surface.js";
import { KindToolbarButton } from "../../../../src/react/internal/toolbar.js";
import type { MarkdownComponents } from "../../../../src/react/markdown.js";
import { ModelControl } from "../../../../src/react/model-control.js";
import { Notice } from "../../../../src/react/notice.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";
import { AI_CHAT_VARIANTS, fixtureChat, fixtureTools } from "../../shared/ai-sdk-chat.js";
import { expose } from "../../shared/expose.js";

const shared = fixtureTools<ReactNode>();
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

const harness = harnessTools();
const hostComponents: MarkdownComponents = { inlineCode: ({ code }) => <kbd>{code}</kbd> };

// The `defaults` variant's additions, made once so rows keep them.
const shareAction = () => <KindToolbarButton aria-label="Share" />;
const footer = (message: ChatViewMessage) =>
  message.role === "assistant" ? <p data-message-footer="">{`Footer of ${message.id}`}</p> : null;

// Generative UI: a `data-a2ui` part is a Surface. Rows are memoized, so the chat reaches each one through context:
// a surface turns read-only once a newer answer arrives, and stops streaming when its answer ends.
const ChatContext = createContext<UseChatHelpers<FixtureMessage> | undefined>(undefined);
const blocks = { ...basicBlocks, ...kindBlocks };
const catalogs = [basicCatalog, kindCatalog];

function ChatSurface({ id, data }: { id: string; data: SurfaceData }) {
  const chat = useContext(ChatContext);
  if (!chat) return null;
  const { readOnly, streaming, onAction } = surfaceState(chat, id);
  return (
    <Surface
      data={data}
      catalogs={catalogs}
      readers={kindReaders}
      blocks={blocks}
      readOnly={readOnly}
      streaming={streaming}
      onAction={onAction}
    />
  );
}

const data: DataRenderers<FixtureMessage, ReactNode> = {
  forecast: ({ data }) => <p data-forecast="">{`${data.city}, ${data.temperature} °C`}</p>,
  a2ui: (props) => <ChatSurface {...props} />,
  "a2ui-error": () => <Notice variant="error" label="Part of this answer couldn't be shown." />,
};

function Chat({ variant }: { variant: string }) {
  const [{ handle, view, send, controls, harness: coding, ...init }] = useState(() => fixtureChat(variant));
  // StrictMode makes a second agent it throws away, which exposed itself last.
  useEffect(
    () => expose({ kindAiChat: handle, ...(handle.resume && { kindResume: handle.resume }) }),
    [handle],
  );
  const chat = useChat<FixtureMessage>({
    ...init,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  handle.send = chat.sendMessage;
  // `defaults` is wide, to show the reading width.
  return (
    <ChatContext.Provider value={chat}>
      <div
        className={`m-4 flex h-[32rem] flex-col gap-3 ${view.starters ? "w-[min(64rem,calc(100vw-2rem))]" : "w-[36rem]"}`}
      >
        <ChatConversation<FixtureMessage>
          chat={chat}
          announceActivity={variant === "activity"}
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
          {...(view.beginning && { onLoadEarlier: () => {}, hasEarlier: false })}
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
          className="min-h-0 flex-1"
        />
        <ChatComposer
          chat={chat}
          {...send}
          aria-label="Message"
          placeholder="Ask anything"
          // `composer`: an empty Context Bar above the prompt, and the host's Model Control and Approval Mode beside Attach.
          {...(variant === "composer" && {
            above: <ContextBar label="Attached context" chips={[]} />,
            controls: (
              <>
                <ModelControl
                  models={controls.models}
                  levels={controls.levels}
                  defaultModel={controls.initial.model}
                  defaultEffort={controls.initial.effort}
                  onModelChange={controls.change("model")}
                  onEffortChange={controls.change("effort")}
                />
                <ApprovalMode defaultValue={controls.initial.mode} onValueChange={controls.change("mode")} />
              </>
            ),
          })}
        />
      </div>
    </ChatContext.Provider>
  );
}

export const cases = Object.fromEntries(
  AI_CHAT_VARIANTS.map((variant) => [variant, () => <Chat variant={variant} />]),
);
