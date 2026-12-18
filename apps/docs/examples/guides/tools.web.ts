import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { bindChat, createChat, defineToolRenderers, terminalTool } from "@/components/ui/web/ai-sdk-chat";
import { defineCodeBlock } from "@/components/ui/web/code-block";
import { defineComposer, type KindComposerElement } from "@/components/ui/web/composer";
import { defineConversation, type KindConversationElement } from "@/components/ui/web/conversation";
import type { ChatMessage } from "./coding-tools";

defineConversation();
defineComposer();
defineCodeBlock();

const root = document.querySelector("#chat") as HTMLElement;
root.innerHTML = `
  <div class="flex h-96 flex-col gap-3">
    <kind-conversation aria-label="Chat" virtualize class="min-h-0 flex-1">
      <kind-conversation-viewport>
        <kind-conversation-content>
          <kind-conversation-empty>
            <kind-conversation-empty-title>Ask the agent to check the sign-in tests</kind-conversation-empty-title>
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
                <ui-token-input-editor aria-label="Prompt" placeholder="Check the sign-in tests"></ui-token-input-editor>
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

const tools = defineToolRenderers<ChatMessage>()({
  read_file: {
    heading: ({ input, status }) => `${status === "complete" ? "Read" : "Reading"} \`${input.path ?? ""}\``,
    output: ({ input, output }) => {
      const code = document.createElement("kind-code-block");
      code.ariaLabel = input.path ?? null;
      code.language = "ts";
      code.code = output?.content ?? "";
      return code;
    },
  },
  run_command: terminalTool({
    command: (input) => input.command,
    output: (output) => output.stdout,
    exitCode: (output) => output.code,
  }),
});

bindChat(
  createChat<ChatMessage>({ sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses }),
  {
    conversation: root.querySelector("kind-conversation") as KindConversationElement,
    composer: root.querySelector("kind-composer") as KindComposerElement,
    tools,
  },
);
