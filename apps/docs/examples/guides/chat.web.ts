import { createTurnSettings } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { DefaultChatTransport } from "ai";
import { bindChat, createChat } from "@/components/ui/web/ai-chat";
import { defineComposer, type KindComposerElement } from "@/components/ui/web/composer";
import { defineConversation, type KindConversationElement } from "@/components/ui/web/conversation";

defineConversation();
defineComposer();

const root = document.querySelector("#chat") as HTMLElement;
root.innerHTML = `
  <div class="flex h-96 flex-col gap-3">
    <kind-conversation aria-label="Chat" class="min-h-0 flex-1">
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
            </div>
            <kind-composer-submit><button></button></kind-composer-submit>
            <kind-composer-stop><button></button></kind-composer-stop>
          </ui-file-input-dropzone>
        </ui-file-input>
      </form>
    </kind-composer>
  </div>`;

// What the person picks in the composer, sent with each request. A change during a turn waits for the next message.
const settings = createTurnSettings({ model: "claude-sonnet-5.5", effort: "medium", mode: "ask" });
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
  models: [
    { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5" },
    { id: "claude-opus-5.5", name: "Claude Opus 5.5" },
    { id: "gpt-6.2-sol", name: "GPT-6.2 Sol" },
  ],
  levels: [
    { value: "low", label: "Low" },
    { value: "medium", label: "Medium" },
    { value: "high", label: "High" },
  ],
  approvalMode: true,
});
