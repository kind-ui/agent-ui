import type { ChatViewMessage } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { type SurfaceData, surfaceState } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui";
import { basicCatalog } from "@kind-ui/agent-ui/experimental/genui";
import { kindCatalog, kindReaders } from "@kind-ui/agent-ui/experimental/genui/kind";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import {
  bindChat,
  createChat,
  type DataRenderers,
  defineToolRenderers,
  harnessTools,
} from "../../../../src/web/ai-sdk-chat.js";
import { defineApprovalMode } from "../../../../src/web/approval-mode.js";
import { defineComposer, type KindComposerElement } from "../../../../src/web/composer.js";
import { defineContextBar } from "../../../../src/web/context-bar.js";
import { defineConversation, type KindConversationElement } from "../../../../src/web/conversation.js";
import { basicBlocks } from "../../../../src/web/genui/blocks.basic.js";
import { kindBlocks } from "../../../../src/web/genui/blocks.kind.js";
import { defineSurface, type KindSurfaceElement } from "../../../../src/web/genui/surface.js";
import type { MarkdownComponents } from "../../../../src/web/markdown.js";
import { defineModelControl } from "../../../../src/web/model-control.js";
import { defineNotice } from "../../../../src/web/notice.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";
import { AI_CHAT_VARIANTS, fixtureChat, fixtureTools } from "../../shared/ai-sdk-chat.js";

const hostComponents: MarkdownComponents = {
  inlineCode: ({ code }) => Object.assign(document.createElement("kbd"), { textContent: code }),
};

const paragraph = (attribute: string, text: string) => {
  const p = document.createElement("p");
  p.setAttribute(attribute, "");
  p.textContent = text;
  return p;
};

const shared = fixtureTools<Element | Text>();
const tools = defineToolRenderers<FixtureMessage>()({
  ...shared,
  get_weather: {
    ...shared.get_weather,
    output: ({ output }) => paragraph("data-weather", `${output?.sky}, ${output?.temperature} °C`),
    artifact: ({ output }) =>
      output ? paragraph("data-weather-card", `Forecast card: ${output.city}`) : document.createTextNode(""),
  },
  lookup_user: {
    render: ({ input, output }) =>
      paragraph("data-user-card", output ? output.name : `Looking up ${input.email ?? ""}`),
  },
  pick_color: {
    render: ({ output, answer }) => {
      if (output) return paragraph("data-color", `Picked ${output.color}`);
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Pick teal";
      button.addEventListener("click", () => void answer({ color: "teal" }));
      return button;
    },
  },
});

// The `defaults` variant's additions.
const shareAction = () => {
  const button = document.createElement("ui-toolbar-button");
  button.innerHTML = `<button aria-label="Share"></button>`;
  return button;
};
const footer = (message: ChatViewMessage) =>
  message.role === "assistant" ? paragraph("data-message-footer", `Footer of ${message.id}`) : undefined;

const forecast: DataRenderers<FixtureMessage, Element | Text>["forecast"] = ({ data }) =>
  paragraph("data-forecast", `${data.city}, ${data.temperature} °C`);

/**
 * Generative UI: a `data-a2ui` part is a `kind-surface`, kept by the part's id so each write of the part feeds the same
 * element, and given `readOnly` and `streaming` again as the chat changes.
 */
function surfaceRenderers(chat: ReturnType<typeof createChat<FixtureMessage>>) {
  defineSurface();
  defineNotice();
  const surfaces = new Map<string, KindSurfaceElement>();
  const refresh = () => {
    for (const [id, surface] of surfaces) {
      const { readOnly, streaming } = surfaceState(chat, id);
      surface.readOnly = readOnly;
      surface.streaming = streaming;
    }
  };
  chat.subscribe(refresh);
  const a2ui = ({ id, data }: { id: string; data: SurfaceData }) => {
    let surface = surfaces.get(id);
    if (!surface) {
      surface = document.createElement("kind-surface");
      // Read once as it connects.
      surface.catalogs = [basicCatalog, kindCatalog];
      surface.readers = kindReaders;
      surface.blocks = { ...basicBlocks, ...kindBlocks };
      surface.addEventListener("surfaceaction", (event) =>
        event.detail.waitUntil(Promise.resolve(surfaceState(chat, id).onAction(event.detail.value))),
      );
      surfaces.set(id, surface);
    }
    surface.data = data;
    const { readOnly, streaming } = surfaceState(chat, id);
    surface.readOnly = readOnly;
    surface.streaming = streaming;
    return surface;
  };
  const error = () => {
    const notice = document.createElement("kind-notice");
    notice.variant = "error";
    notice.label = "Part of this answer couldn't be shown.";
    return notice;
  };
  return { a2ui, "a2ui-error": error };
}

function chat(root: HTMLElement, variant: string) {
  defineConversation();
  defineComposer();
  const {
    view: { virtualize, minimap, ...view },
    send,
    controls,
    harness: coding,
    ...init
  } = fixtureChat(variant);
  // `defaults` is wide, to show the reading width.
  root.innerHTML = `
    <div class="m-4 flex h-[32rem] ${view.starters ? "w-[min(64rem,calc(100vw-2rem))]" : "w-[36rem]"} flex-col gap-3">
      ${view.starters ? `<h2 data-chat-title>Sign in fix</h2>` : ""}
      <kind-conversation aria-label="Chat" class="min-h-0 flex-1"${virtualize === false ? "" : " virtualize"}>
        <kind-conversation-viewport>
          <kind-conversation-content></kind-conversation-content>
        </kind-conversation-viewport>
        <kind-conversation-jump><button hidden></button></kind-conversation-jump>
      </kind-conversation>
      <kind-composer>
        <form aria-label="Message">
          <ui-file-input>
            <ui-file-input-dropzone>
              <kind-composer-attachments><kind-attachments aria-label="Attachments"></kind-attachments></kind-composer-attachments>
              <kind-composer-input>
                <ui-token-input>
                  <ui-token-input-editor aria-label="Prompt" placeholder="Ask anything"></ui-token-input-editor>
                </ui-token-input>
              </kind-composer-input>
              <div data-chat-composer-controls>
                <ui-file-input-trigger><button type="button" aria-label="Attach files"></button></ui-file-input-trigger>
              </div>
              <kind-composer-submit><button></button></kind-composer-submit>
              <kind-composer-stop><button></button></kind-composer-stop>
            </ui-file-input-dropzone>
          </ui-file-input>
        </form>
      </kind-composer>
    </div>`;
  // `composer`: an empty Context Bar above the prompt, and the host's Model Control and Approval Mode beside Attach.
  if (variant === "composer") {
    defineContextBar();
    const bar = document.createElement("kind-context-bar");
    bar.label = "Attached context";
    bar.chips = [];
    root.querySelector("ui-file-input-dropzone")?.prepend(bar);
    defineModelControl();
    defineApprovalMode();
    const control = document.createElement("kind-model-control");
    Object.assign(control, {
      models: controls.models,
      levels: controls.levels,
      defaultModel: controls.initial.model,
      defaultEffort: controls.initial.effort,
    });
    control.addEventListener("modelchange", (event) => controls.change("model")(event.detail.value));
    control.addEventListener("effortchange", (event) => controls.change("effort")(event.detail.value));
    const mode = document.createElement("kind-approval-mode");
    mode.value = controls.initial.mode;
    mode.addEventListener("modechange", (event) => controls.change("mode")(event.detail.value));
    root.querySelector("[data-chat-composer-controls]")?.append(control, mode);
  }
  const conversation = root.querySelector("kind-conversation") as KindConversationElement;
  if (minimap) conversation.minimap = true;
  if (view.beginning) {
    conversation.canLoadEarlier = true;
    conversation.hasEarlier = false;
  }
  const created = createChat<FixtureMessage>({
    ...init,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  init.handle.send = (message) => created.sendMessage(message);
  const data: DataRenderers<FixtureMessage, Element | Text> = { forecast, ...surfaceRenderers(created) };
  bindChat<FixtureMessage>(created, {
    conversation,
    announceActivity: variant === "activity",
    composer: root.querySelector("kind-composer") as KindComposerElement,
    ...view,
    ...(view.extensions && { markdownComponents: hostComponents }),
    ...(view.starters
      ? { messageActions: shareAction, messageFooter: footer }
      : { emptyTitle: "Ask anything" }),
    ...send,
    ...(coding ? harnessTools() : { tools }),
    data,
  });
}

export const cases = Object.fromEntries(
  AI_CHAT_VARIANTS.map((variant) => [variant, (root: HTMLElement) => chat(root, variant)]),
);
