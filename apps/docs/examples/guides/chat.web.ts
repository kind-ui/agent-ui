import { createTurnSettings } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { DefaultChatTransport } from "ai";
import { bindChat, createChat } from "@/components/ui/web/ai-sdk-chat";
import { defineApprovalMode } from "@/components/ui/web/approval-mode";
import { defineComposer, type KindComposerElement } from "@/components/ui/web/composer";
import { defineConversation, type KindConversationElement } from "@/components/ui/web/conversation";
import { defineModelControl } from "@/components/ui/web/model-control";

defineConversation();
defineComposer();
defineModelControl();
defineApprovalMode();

const root = document.querySelector("#chat") as HTMLElement;
root.innerHTML = `
  <div class="flex h-96 flex-col gap-3">
    <kind-conversation aria-label="Chat" virtualize class="min-h-0 flex-1">
      <kind-conversation-viewport>
        <kind-conversation-content>
          <kind-conversation-empty>
            <kind-conversation-empty-title>Ask anything</kind-conversation-empty-title>
          </kind-conversation-empty>
        </kind-conversation-content>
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
              <kind-model-control default-model="claude-sonnet-5.5" default-effort="medium"></kind-model-control>
              <kind-approval-mode value="ask"></kind-approval-mode>
            </div>
            <kind-composer-submit><button></button></kind-composer-submit>
            <kind-composer-stop><button></button></kind-composer-stop>
          </ui-file-input-dropzone>
        </ui-file-input>
      </form>
    </kind-composer>
  </div>`;

// What the person picks in the composer's controls, sent with each request. A change made during a turn waits for the
// next message, and the composer says so.
const settings = createTurnSettings({ model: "claude-sonnet-5.5", effort: "medium", mode: "ask" });
const choose = (key: "model" | "effort" | "mode") => (value: string) =>
  settings.set({ ...settings.get(), [key]: value });

const model = root.querySelector("kind-model-control")!;
model.models = [
  { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5" },
  { id: "claude-opus-5.5", name: "Claude Opus 5.5" },
  { id: "gpt-6.2-sol", name: "GPT-6.2 Sol" },
];
model.levels = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];
model.addEventListener("modelchange", (event) => choose("model")(event.detail.value));
model.addEventListener("effortchange", (event) => choose("effort")(event.detail.value));
root
  .querySelector("kind-approval-mode")!
  .addEventListener("modechange", (event) => choose("mode")(event.detail.value));
const chat = createChat({
  transport: new DefaultChatTransport({
    prepareSendMessagesRequest: ({ id, messages, body }) => ({
      body: { ...body, id, messages, settings: settings.forRequest(id, messages) },
    }),
  }),
});

bindChat(chat, {
  conversation: root.querySelector("kind-conversation") as KindConversationElement,
  composer: root.querySelector("kind-composer") as KindComposerElement,
  starters: ["Explain how streaming works", "Write a haiku about tests"],
  contextSize: 128_000,
  settings,
});
