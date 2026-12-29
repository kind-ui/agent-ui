import type { AttachmentItem } from "@kind-ui/agent-ui/core";
import { defineAttachments, type KindAttachmentsElement } from "../../../../src/web/attachments.js";
import { defineComposer, type KindComposerElement } from "../../../../src/web/composer.js";
import { defineQueue } from "../../../../src/web/queue.js";
import {
  attachmentItems,
  attachmentsHost,
  draftOptions,
  fixtureCommands,
  fixtureMentions,
  history,
  recorder,
  skillTriggers,
  uploadOptions,
} from "../../shared/composer.js";

const unsettled = new Promise<void>(() => {});

const markup = (attributes: string, engine = false) => `
  <div class="mx-auto max-w-xl p-6">
    <kind-composer ${attributes}>
      <form aria-label="Message">
        <ui-file-input>
          <ui-file-input-dropzone>
            ${engine ? "<kind-queue></kind-queue>" : ""}
            <kind-composer-attachments><kind-attachments aria-label="Attachments"></kind-attachments></kind-composer-attachments>
            <kind-composer-input>
              <ui-token-input>
                <ui-token-input-editor aria-label="Prompt" placeholder="Ask anything. Type @ to mention, / for commands"></ui-token-input-editor>
                <kind-composer-trigger-menu>
                  <kind-internal-trigger-menu>
                    <ui-trigger-menu>
                      <ui-trigger-menu-content>
                        <ui-trigger-menu-empty>No matches</ui-trigger-menu-empty>
                        <ui-trigger-menu-list></ui-trigger-menu-list>
                      </ui-trigger-menu-content>
                    </ui-trigger-menu>
                  </kind-internal-trigger-menu>
                </kind-composer-trigger-menu>
              </ui-token-input>
            </kind-composer-input>
            <ui-file-input-trigger><button type="button" aria-label="Attach files"></button></ui-file-input-trigger>
            <kind-composer-restored></kind-composer-restored>
            <kind-composer-submit><button></button></kind-composer-submit>
            <kind-composer-stop><button></button></kind-composer-stop>
            ${
              engine
                ? `<div style="grid-area: restored">
                     <kind-composer-stash><button>Stash draft</button></kind-composer-stash>
                     <kind-composer-restore-stash><button>Restore stashed draft</button></kind-composer-restore-stash>
                   </div>
                   <kind-composer-send-menu></kind-composer-send-menu>`
                : ""
            }
          </ui-file-input-dropzone>
        </ui-file-input>
      </form>
    </kind-composer>
  </div>
  ${engine ? '<button type="button" data-finish>Finish turn</button>' : ""}`;

function full(root: HTMLElement, params: URLSearchParams, submitOn: "enter" | "mod-enter") {
  defineComposer();
  const focus = params.has("focus") ? " focus-on-paste focus-on-open" : "";
  const engine = params.has("engine");
  if (engine) defineQueue();
  const options = engine ? " running hold-send draft-stash" : "";
  root.innerHTML = markup(
    `accept="image/*,.txt,.md" max-size="3072" submit-on="${submitOn}"${focus}${options}`,
    engine,
  );
  const composer = root.querySelector("kind-composer") as KindComposerElement;
  const attachments = root.querySelector("kind-composer-attachments");
  if (attachments) {
    attachments.onRemove = (id) => {
      attachments.items = attachments.items?.filter((item) => item.id !== id);
    };
    attachments.onRetry = (id) => {
      attachments.items = attachments.items?.map((item) =>
        item.id === id ? { id, name: item.name, progress: 0 } : item,
      );
    };
  }
  if (params.has("custom")) {
    const submit = root.querySelector("kind-composer-submit > button");
    const stop = root.querySelector("kind-composer-stop > button");
    if (submit) submit.textContent = "Send prompt";
    if (stop) stop.textContent = "Stop reply";
    root
      .querySelector("ui-file-input-dropzone")
      ?.insertAdjacentHTML("beforeend", "<span data-unplaced>Unplaced control</span>");
  }
  root.querySelector("[data-finish]")?.addEventListener("click", () => {
    composer.running = false;
  });
  const { onSubmit, onStop } = recorder();
  const input = root.querySelector("kind-composer-input");
  if (input && params.has("submit-skill"))
    input.tokenKinds = { mention: { render: ({ label }) => document.createTextNode(`Skill: ${label}`) } };
  const triggerMenu = root.querySelector("kind-composer-trigger-menu");
  if (triggerMenu && params.has("skill-trigger")) {
    triggerMenu.renderItem = ({ label }) => {
      const row = document.createElement("strong");
      row.textContent = `${label} (custom row)`;
      return row;
    };
  }
  if (params.has("skill-trigger")) composer.triggers = skillTriggers(params);
  Object.assign(composer, {
    mentions: fixtureMentions(params),
    commands: fixtureCommands(params),
    history,
    canStop: params.has("stop"),
    ...draftOptions(params),
    ...uploadOptions(params),
  });
  const motion = params.get("motion");
  if (motion !== null) {
    composer.setAttribute("motion", motion);
    root.querySelector("kind-queue")?.setAttribute("motion", motion);
  }
  if (focus) composer.parentElement?.insertAdjacentHTML("beforeend", '<input aria-label="Elsewhere">');
  composer.addEventListener("stop", onStop);
  composer.addEventListener("composersubmit", ({ detail }) => detail.waitUntil(onSubmit(detail.value)));
  composer.addEventListener("valuechange", (event) => {
    if ((window as { refuseEdits?: boolean }).refuseEdits) event.preventDefault();
  });
  root.querySelector("ui-token-input-editor")?.addEventListener("keydown", (event) => {
    if ((event as KeyboardEvent).key === "Enter" && (window as { blockEnter?: boolean }).blockEnter) {
      event.preventDefault();
    }
  });
  Object.assign(window, {
    unmountComposer: () => composer.remove(),
    remountComposer: () => full(root, params, submitOn),
    setDraftKey: (key: string) => composer.setAttribute("draft-key", key),
    composerEditor: composer.api,
    setHostItems: (items: AttachmentItem[]) => {
      if (attachments) attachments.items = items;
    },
  });
}

export const cases = {
  shell: (root: HTMLElement) => {
    defineComposer();
    root.innerHTML = markup("").replace(
      '<form aria-label="Message">',
      '<form aria-label="Message" class="border-[rgb(1,2,3)] data-[pending]:opacity-50">',
    );
    root.querySelector("kind-composer")?.addEventListener("composersubmit", (event) => {
      event.detail.waitUntil(unsettled);
    });
  },
  full: (root: HTMLElement, params: URLSearchParams) => full(root, params, "enter"),
  "mod-enter": (root: HTMLElement, params: URLSearchParams) => full(root, params, "mod-enter"),
  attachments: (root: HTMLElement, params: URLSearchParams) => {
    defineAttachments();
    root.innerHTML = `<div class="p-6"><kind-attachments aria-label="Files"></kind-attachments></div>`;
    const list = root.querySelector("kind-attachments") as KindAttachmentsElement;
    if (params.has("motion")) list.setAttribute("motion", params.get("motion") as string);
    Object.assign(list, { items: attachmentItems(), canRemove: true });
    const update = (change: (items: AttachmentItem[]) => AttachmentItem[]) => {
      list.items = change([...(list.items ?? [])]);
    };
    attachmentsHost(update);
    list.addEventListener("remove", (event) => {
      const id = event.detail.value;
      update((items) => items.filter((item) => item.id !== id));
    });
  },
};
