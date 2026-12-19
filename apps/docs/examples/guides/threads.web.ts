import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { bindThreads, type ChatStore, createChat, createThreads } from "@/components/ui/web/ai-sdk-chat";
import { defineComposer, type KindComposerElement } from "@/components/ui/web/composer";
import { defineConversation, type KindConversationElement } from "@/components/ui/web/conversation";
import { defineThreadList, type KindThreadListElement } from "@/components/ui/web/thread-list";

defineThreadList();
defineConversation();
defineComposer();

const root = document.querySelector("#chat") as HTMLElement;
root.innerHTML = `
  <div class="flex h-[28rem] flex-col gap-3 sm:flex-row">
    <kind-thread-list label="Chats" class="h-48 shrink-0 sm:h-auto sm:w-56"></kind-thread-list>
    <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <kind-conversation aria-label="Chat" virtualize class="min-h-0 flex-1">
        <kind-conversation-viewport>
          <kind-conversation-content>
            <kind-conversation-empty>
              <kind-conversation-empty-title>Ask anything</kind-conversation-empty-title>
            </kind-conversation-empty>
            <kind-conversation-skeleton hidden></kind-conversation-skeleton>
            <kind-conversation-loading hidden></kind-conversation-loading>
            <kind-conversation-error hidden></kind-conversation-error>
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
    </div>
  </div>`;

const request = (path: string, init?: RequestInit) =>
  fetch(path, init).then((response) =>
    response.ok ? response.json() : Promise.reject(new Error(response.statusText)),
  );

// Your routes over your store: a file per chat, a database, or Upstash's `createChatHistory`.
const store: ChatStore = {
  list: () => request("/api/chats"),
  load: (id) => request(`/api/chats/${id}`),
  rename: (id, title) => request(`/api/chats/${id}`, { method: "PATCH", body: JSON.stringify({ title }) }),
  remove: (id) => request(`/api/chats/${id}`, { method: "DELETE" }),
};

bindThreads(
  createThreads({
    store,
    chat: ({ id, messages }) =>
      createChat({
        id,
        messages,
        sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
      }),
  }),
  {
    list: root.querySelector("kind-thread-list") as KindThreadListElement,
    conversation: root.querySelector("kind-conversation") as KindConversationElement,
    composer: root.querySelector("kind-composer") as KindComposerElement,
  },
);
