import { bindChat } from "../../../../src/web/ai-sdk-chat.js";
import { defineComposer, type KindComposerElement } from "../../../../src/web/composer.js";
import { defineConversation, type KindConversationElement } from "../../../../src/web/conversation.js";
import { defineNotice } from "../../../../src/web/notice.js";
import { connectFixture, signInMessage } from "../../shared/acp-chat.js";

function chat(root: HTMLElement) {
  defineConversation();
  defineComposer();
  defineNotice();
  root.innerHTML = `
    <div class="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
      <kind-conversation aria-label="Chat" class="min-h-0 flex-1" virtualize>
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
                  <ui-token-input-editor aria-label="Prompt"></ui-token-input-editor>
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
  const frame = root.firstElementChild as HTMLElement;
  const conversation = root.querySelector("kind-conversation") as KindConversationElement;
  const composer = root.querySelector("kind-composer") as KindComposerElement;
  const fixture = connectFixture();
  bindChat(fixture.chat, { conversation, composer });

  // The sign-in notice, shown while the agent asks for it.
  const notice = document.createElement("kind-notice");
  notice.variant = "error";
  notice.label = "Sign in to the agent";
  const description = document.createElement("kind-notice-description");
  description.textContent = "Choose a sign-in method.";
  const actions = document.createElement("kind-notice-actions");
  notice.append(description, actions);
  let methods: typeof fixture.chat.authMethods | undefined;
  const show = () => {
    const { authRequired, authMethods, status } = fixture.chat;
    composer.disabled = authRequired;
    if (!authRequired) return notice.remove();
    if (methods !== authMethods) {
      methods = authMethods;
      actions.replaceChildren(
        ...authMethods.map(({ id, name }) => {
          const button = Object.assign(document.createElement("button"), {
            type: "button",
            textContent: name,
          });
          button.addEventListener("click", async () => {
            description.textContent = "Choose a sign-in method.";
            try {
              await fixture.chat.authenticate(id);
            } catch (error) {
              description.textContent = signInMessage(error);
            }
          });
          return button;
        }),
      );
    }
    for (const button of actions.querySelectorAll("button")) button.disabled = status === "submitted";
    if (!notice.isConnected) frame.prepend(notice);
  };
  fixture.chat.subscribe(show);
  show();
}

export const cases = { chat };
