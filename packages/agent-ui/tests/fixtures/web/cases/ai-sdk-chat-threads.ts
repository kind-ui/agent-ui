import { bindThreads, createChat, createThreads } from "../../../../src/web/ai-sdk-chat.js";
import { defineComposer, type KindComposerElement } from "../../../../src/web/composer.js";
import { defineConversation, type KindConversationElement } from "../../../../src/web/conversation.js";
import { defineThreadList, type KindThreadListElement } from "../../../../src/web/thread-list.js";
import type { FixtureMessage } from "../../shared/ai-sdk.js";
import { fixtureThreads } from "../../shared/ai-sdk-chat.js";

function threads(root: HTMLElement, size?: number) {
  defineThreadList();
  defineConversation();
  defineComposer();
  root.innerHTML = `
    <div class="m-4 flex h-[32rem] w-[56rem] gap-3">
      <kind-thread-list label="Chats" now="2026-12-05" class="w-64"></kind-thread-list>
      <div class="flex min-w-0 flex-1 flex-col gap-3">
        <kind-conversation aria-label="Chat" class="min-h-0 flex-1" virtualize>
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
  const { store, newId, now, init } = fixtureThreads(size);
  bindThreads(
    createThreads<FixtureMessage>({
      store,
      newId,
      now,
      chat: ({ id, messages }) => createChat<FixtureMessage>({ id, messages, ...init }),
    }),
    {
      list: root.querySelector("kind-thread-list") as KindThreadListElement,
      conversation: root.querySelector("kind-conversation") as KindConversationElement,
      composer: root.querySelector("kind-composer") as KindComposerElement,
    },
  );
}

export const cases = {
  basic: (root: HTMLElement) => threads(root),
  "many-50": (root: HTMLElement) => threads(root, 50),
  "many-1000": (root: HTMLElement) => threads(root, 1000),
};
