import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { bindChat, createChat, createChatConnection } from "@/components/ui/web/ai-sdk-chat";
import { defineComposer, type KindComposerElement } from "@/components/ui/web/composer";
import { defineConversation, type KindConversationElement } from "@/components/ui/web/conversation";

defineConversation();
defineComposer();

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
            <ui-file-input-trigger><button type="button" aria-label="Attach files"></button></ui-file-input-trigger>
            <kind-composer-submit><button></button></kind-composer-submit>
            <kind-composer-stop><button></button></kind-composer-stop>
          </ui-file-input-dropzone>
        </ui-file-input>
      </form>
    </kind-composer>
  </div>`;

// One connection per chat, made before its transport, which fetches through it.
const connection = createChatConnection({
  // Stop cancels the run on the server; without it, Stop only disconnects.
  stop: ({ chatId, message }) =>
    fetch(`/api/chat/${encodeURIComponent(chatId)}/stop`, {
      method: "POST",
      body: JSON.stringify({ message }),
    }),
});
const chat = createChat({
  transport: new WorkflowChatTransport({ api: "/api/chat", fetch: connection.fetch }),
});

bindChat(chat, {
  conversation: root.querySelector("kind-conversation") as KindConversationElement,
  composer: root.querySelector("kind-composer") as KindComposerElement,
  // Shows Connection Status while the transport reconnects, and sends Stop to your stop route first.
  connection,
});
