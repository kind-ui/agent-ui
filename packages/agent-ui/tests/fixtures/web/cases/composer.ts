import type { AttachmentItem } from "@kind-ui/agent-ui/core";
import { defineAttachments, type KindAttachmentsElement } from "../../../../src/web/attachments.js";
import { defineComposer, type KindComposerElement } from "../../../../src/web/composer.js";
import {
  attachmentItems,
  attachmentsHost,
  commands,
  draftOptions,
  history,
  mentions,
  recorder,
  uploadOptions,
} from "../../shared/composer.js";

const unsettled = new Promise<void>(() => {});

const markup = (attributes: string) => `
  <div class="mx-auto max-w-xl p-6">
    <kind-composer ${attributes}>
      <form aria-label="Message">
        <ui-file-input>
          <ui-file-input-dropzone>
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
          </ui-file-input-dropzone>
        </ui-file-input>
      </form>
    </kind-composer>
  </div>`;

function full(root: HTMLElement, params: URLSearchParams, submitOn: "enter" | "mod-enter") {
  defineComposer();
  const focus = params.has("focus") ? " focus-on-paste focus-on-open" : "";
  root.innerHTML = markup(`accept="image/*,.txt,.md" max-size="3072" submit-on="${submitOn}"${focus}`);
  const composer = root.querySelector("kind-composer") as KindComposerElement;
  const { onSubmit, onStop } = recorder();
  Object.assign(composer, {
    mentions,
    commands,
    history,
    canStop: params.has("stop"),
    ...draftOptions(params),
    ...uploadOptions(params),
  });
  if (params.has("motion")) composer.setAttribute("motion", params.get("motion") as string);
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
