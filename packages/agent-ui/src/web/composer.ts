import "@ui-sdk/web/file-input";
import "@ui-sdk/web/popover";
import "@ui-sdk/web/token-input";
import {
  type ComposerApi,
  type ComposerDraft,
  type ComposerOptions,
  type ComposerSendMenuState,
  type ComposerState,
  type ComposerSteerDetails,
  type ComposerTokenKinds,
  type ComposerTriggerRow,
  type ComposerValueChangeReason,
  composerControlBoxes,
  composerPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, type UiActionDetail, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement, UiPartElement } from "@ui-sdk/web/events";
import type { Token } from "@ui-sdk/web/token-input";
import { defineAttachments } from "./attachments.js";
import { defineInternalMenu, menuElement, placeMenuChild } from "./internal/menu.js";
import { defineInternalTriggerMenu } from "./internal/trigger-menu.js";

const SEND_MENU = `<kind-internal-menu><ui-menu><kind-composer-steer><button></button></kind-composer-steer><kind-composer-send-menu-trigger data-menu-part="trigger"><ui-menu-trigger><button type="button" data-agent-hidden><span data-composer-chevron aria-hidden="true"></span></button></ui-menu-trigger></kind-composer-send-menu-trigger><ui-menu-content side="top" align="end" side-offset="8" data-composer-send-menu></ui-menu-content></ui-menu></kind-internal-menu>`;

// Parts this element filled in, and so keeps drawing. Kept across instances, since UI SDK rebuilds one when the
// element returns to the page.
const owned = new WeakSet<Element>();
const drawn = new WeakMap<Element, unknown>();
const drawAttachmentParts = new WeakMap<HTMLElement, () => void>();
const previousCodecs = new WeakMap<Element, unknown>();

const write = (el: Element | null, text: string) => {
  if (el && el.textContent !== text) el.textContent = text;
};

// A row's check, words and keys, as React's default rows are, kept by `value` so an open menu keeps its rows.
function drawSendItems(content: Element, items: ComposerSendMenuState["items"]): void {
  if (!content.firstElementChild) owned.add(content);
  if (!owned.has(content) || drawn.get(content) === items) return;
  drawn.set(content, items);
  const doc = content.ownerDocument;
  let before: Element | null = content.firstElementChild;
  const place = (child: Element) => {
    placeMenuChild(content, child, before);
    before = child.nextElementSibling;
  };
  const kept = new Set<Element>();
  for (const item of items) {
    if (item.value === "stop-and-send") {
      const separator =
        content.querySelector(":scope > ui-menu-separator") ?? menuElement(doc, "ui-menu-separator");
      place(separator);
      kept.add(separator);
    }
    let row = content.querySelector(`:scope > ui-menu-item[value="${item.value}"]`);
    if (!row) {
      row = menuElement(doc, "ui-menu-item", { value: item.value });
      row.innerHTML =
        '<span data-composer-check aria-hidden="true"></span><span data-composer-send-text><span data-composer-send-label></span><span data-composer-send-description></span></span><kbd data-composer-send-keys></kbd>';
    }
    if (row.getAttribute("label") !== item.label) row.setAttribute("label", item.label);
    if (row.hasAttribute("data-current") !== item.checked) row.toggleAttribute("data-current", item.checked);
    write(row.querySelector("[data-composer-send-label]"), item.label);
    write(row.querySelector("[data-composer-send-description]"), item.description);
    const keys = row.querySelector("[data-composer-send-keys]") as HTMLElement;
    write(keys, item.shortcut);
    keys.hidden = !item.shortcut;
    place(row);
    kept.add(row);
  }
  for (const child of [...content.children]) if (!kept.has(child)) child.remove();
}

// Writes only what changed: setting a UI SDK element's property makes it render again.
function assign(el: Element | null, properties: Record<string, unknown>): void {
  if (!el) return;
  const target = el as unknown as Record<string, unknown>;
  for (const [name, value] of Object.entries(properties)) {
    if (target[name] !== value) target[name] = value;
  }
}

// The Trigger Menu's hint, status and category heading, added once, as React's `ComposerTriggerMenu` renders them.
function drawTriggerParts(menu: Element, label: string | null): void {
  if (!menu.querySelector(":scope > template")) {
    menu.insertAdjacentHTML(
      "afterbegin",
      "<template><ui-trigger-menu-content data-composer-trigger-popup></ui-trigger-menu-content><ui-trigger-menu-item data-composer-trigger-default></ui-trigger-menu-item></template>",
    );
  }
  if (!menu.querySelector(":scope > ui-trigger-menu-status")) {
    menu.insertAdjacentHTML(
      "afterbegin",
      "<ui-trigger-menu-hint data-composer-trigger-hint></ui-trigger-menu-hint><ui-trigger-menu-status data-composer-trigger-status></ui-trigger-menu-status>",
    );
  }
  const content = menu.querySelector(":scope > ui-trigger-menu-content");
  content?.toggleAttribute("data-composer-trigger-popup", true);
  if (content && !content.querySelector(":scope > kind-composer-trigger-heading")) {
    content.insertAdjacentHTML(
      "afterbegin",
      "<kind-composer-trigger-heading><kind-composer-trigger-back></kind-composer-trigger-back><span></span></kind-composer-trigger-heading>",
    );
  }
  if (label !== null) write(content?.querySelector("kind-composer-trigger-heading > span") ?? null, label);
}

// The list draws its items from data with only their labels, so each gets its description and category mark here.
function drawTriggerRows(
  menu: Element,
  rowOf: ComposerApi["triggerRow"],
  renderItem: KindComposerTriggerMenuElement["renderItem"],
): void {
  for (const item of menu.querySelectorAll<HTMLElement>(
    "ui-trigger-menu-item[data-composer-trigger-default]:not([data-composer-row])",
  )) {
    const row = rowOf(item.getAttribute("value") ?? "", item.getAttribute("label") ?? undefined);
    item.setAttribute("data-composer-row", "");
    if (!row) continue;
    item.ariaLabel = row.label;
    if (renderItem) {
      item.replaceChildren(renderItem(row));
      continue;
    }
    const label = document.createElement("span");
    label.dataset.composerTriggerLabel = "";
    label.textContent = row.label;
    item.replaceChildren(label);
    if (row.description) {
      item.title = row.description;
      const description = document.createElement("span");
      description.dataset.description = "";
      description.textContent = row.description;
      item.append(description);
    }
    if (row.category)
      item.insertAdjacentHTML("beforeend", '<span data-composer-category aria-hidden="true"></span>');
  }
}

const MORE = `<ui-popover data-composer-more-popover><kind-composer-controls-more><ui-popover-trigger><button type="button" data-kind-icon-button data-composer-more></button></ui-popover-trigger></kind-composer-controls-more><ui-popover-content keep-mounted side="top" align="end" side-offset="8" data-kind-popup data-composer-controls-menu></ui-popover-content></ui-popover>`;

const place = (parent: Element, child: Element, before: Element | null) => {
  if (child.parentElement === parent && child.nextElementSibling === before) return;
  const target = parent as Element & { moveBefore?: (node: Node, child: Node | null) => void };
  // `moveBefore` keeps a focused or open control as it is.
  if (target.moveBefore && child.isConnected && parent.isConnected) target.moveBefore(child, before);
  else parent.insertBefore(child, before);
};

// The host's controls, numbered in the order they were written, as many in the row as fit and the rest in the popover.
function drawControls(controls: Element, fit: number | null): void {
  if (!controls.querySelector(":scope > [data-composer-more-popover]"))
    controls.insertAdjacentHTML("beforeend", MORE);
  const popover = controls.querySelector(":scope > [data-composer-more-popover]") as Element;
  const menu = popover.querySelector("[data-composer-controls-menu]") as Element;
  const order = (el: Element) => Number(el.getAttribute("data-composer-control"));
  const visible = composerControlBoxes(controls);
  // New children go after the ones already numbered, and the numbers stay dense as children leave.
  const items = [
    ...[...visible, ...Array.from(menu.children)]
      .filter((child) => child.hasAttribute("data-composer-control"))
      .sort((a, b) => order(a) - order(b)),
    ...visible.filter((child) => !child.hasAttribute("data-composer-control")),
  ];
  items.forEach((item, index) => {
    if (item.getAttribute("data-composer-control") !== String(index))
      item.setAttribute("data-composer-control", String(index));
  });
  if (controls.getAttribute("count") !== String(items.length))
    controls.setAttribute("count", String(items.length));
  const shown = fit ?? items.length;
  // From the end, so each one's next sibling is already in place.
  let before: Element | null = null;
  for (const item of items.slice(shown).reverse()) {
    place(menu, item, before);
    before = item;
  }
  before = popover;
  for (const item of items.slice(0, shown).reverse()) {
    place(controls, item, before);
    before = item;
  }
  const button = popover.querySelector("[data-composer-more]") as HTMLElement;
  if (button.ariaLabel !== "More controls") button.ariaLabel = "More controls";
}

function renderToken(token: Token, host: HTMLElement): void {
  host.innerHTML =
    "<ui-token-input-token><span></span><ui-token-input-token-remove></ui-token-input-token-remove></ui-token-input-token>";
  const label = host.querySelector("span") as HTMLSpanElement;
  const kind = host.closest("kind-composer-input")?.tokenKinds?.[token.type];
  if (kind?.icon) label.append(kind.icon.cloneNode(true));
  label.append(kind?.render ? kind.render(token) : token.label);
}

/**
 * `<kind-composer>` wraps a `<form aria-label="…">` whose content is a File Input drop zone:
 *
 * ```html
 * <kind-composer>
 *   <form aria-label="Message">
 *     <ui-file-input><ui-file-input-dropzone>
 *       <kind-composer-attachments><kind-attachments aria-label="Attachments"></kind-attachments></kind-composer-attachments>
 *       <kind-composer-input><ui-token-input>
 *         <ui-token-input-editor aria-label="Prompt" placeholder="Ask anything"></ui-token-input-editor>
 *         <kind-composer-trigger-menu><kind-internal-trigger-menu><ui-trigger-menu><ui-trigger-menu-content>
 *           <ui-trigger-menu-empty>No matches</ui-trigger-menu-empty><ui-trigger-menu-list></ui-trigger-menu-list>
 *         </ui-trigger-menu-content></ui-trigger-menu></kind-internal-trigger-menu></kind-composer-trigger-menu>
 *       </ui-token-input></kind-composer-input>
 *       <ui-file-input-trigger><button type="button" aria-label="Attach files"></button></ui-file-input-trigger>
 *       <kind-composer-restored></kind-composer-restored>
 *       <kind-composer-submit><button></button></kind-composer-submit>
 *       <kind-composer-stop><button></button></kind-composer-stop>
 *       <kind-composer-send-menu></kind-composer-send-menu>
 *     </ui-file-input-dropzone></ui-file-input>
 *   </form>
 * </kind-composer>
 * ```
 *
 * Set `mentions`, `commands`, `history` and `upload` as properties. `onSubmit` is a `composersubmit` event whose listeners
 * call `event.detail.waitUntil(promise)`. The `can-stop` attribute shows Stop while pending or `running`; it fires
 * `stop`. With `running` and `can-steer`, an empty `kind-composer-send-menu` fills in Steer and its menu, which fire
 * `composersteer` with the draft as `detail.value` and `detail.mode`.
 * With `draft-key` and the `draftStorage` property, an empty `kind-composer-restored` fills in "Draft restored" and
 * its `kind-composer-discard`. Controls written in a `kind-composer-controls` that don't fit its row move into a
 * popover that "More controls" opens.
 */
export function defineComposer(): void {
  if (customElements.get("kind-composer")) return;
  defineAttachments();
  defineInternalMenu();
  defineInternalTriggerMenu();
  createParts(composerPrimitive, {
    root: {
      tag: "kind-composer",
      target: wrappedChild("form"),
      display: "contents",
      kinds: { canStop: "boolean", canSteer: "boolean" },
      // Without the attribute the callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => ({
        ...((el as KindComposerElement).canStop ? {} : { onStop: undefined }),
        ...((el as KindComposerElement).canSteer ? {} : { onSteer: undefined }),
      }),
      events: { onSubmit: "composersubmit", onSteer: "composersteer" },
      defaults: { agentConfirm: true },
      state: {
        value: {
          get: (api) => api.getValue(),
          set: (api, value) => api.setValue(value ?? ""),
        },
      },
      api: [
        "getValue",
        "setValue",
        "appendText",
        "insertText",
        "focusEditor",
        "getSelection",
        "insertToken",
        "removeAttachment",
        "submit",
      ],
      render: (el, instance) => {
        const api = instance.api as ComposerApi;
        let lengthAlert: HTMLElement | undefined;
        let attachmentPart: HTMLElement | undefined;
        const drawAttachments = () => {
          const parts = el.querySelector("kind-composer-attachments");
          if (attachmentPart && attachmentPart !== parts) drawAttachmentParts.delete(attachmentPart);
          attachmentPart = parts ?? undefined;
          if (!parts) return;
          drawAttachmentParts.set(parts, drawAttachments);
          const { onRemove, onRetry, ...attachments } = api.partState.attachments(
            instance.get() as ComposerState,
            parts,
          );
          assign(parts.querySelector("kind-attachments"), {
            ...attachments,
            removeHandler: onRemove,
            retryHandler: onRetry,
          });
        };
        const draw = () => {
          const sendMenu = el.querySelector("kind-composer-send-menu");
          if (sendMenu && !sendMenu.firstElementChild) sendMenu.innerHTML = SEND_MENU;
          const restored = el.querySelector("kind-composer-restored");
          if (restored && !restored.firstElementChild && !restored.textContent?.trim()) {
            restored.innerHTML =
              "<span>Draft restored</span><kind-composer-discard><button>Discard</button></kind-composer-discard>";
          }
          const state = instance.get() as ComposerState;
          const { fileInput } = api.partState.root(state);
          const { tokenInput, hasLengthLimit } = api.partState.input(state);
          const input = el.querySelector("kind-composer-input");
          if (!hasLengthLimit) {
            lengthAlert?.remove();
            lengthAlert = undefined;
          } else if (input && !input.querySelector(":scope > kind-composer-length-alert")) {
            lengthAlert = el.ownerDocument.createElement("kind-composer-length-alert");
            input.append(lengthAlert);
          }
          assign(el.querySelector("ui-file-input"), {
            multiple: fileInput.multiple,
            disabled: fileInput.disabled,
            accept: fileInput.accept,
            maxSize: fileInput.maxSize,
            controller: fileInput.controller,
          });
          const editor = el.querySelector("ui-token-input");
          if (editor) {
            if (tokenInput.codec) {
              if (!previousCodecs.has(editor)) {
                previousCodecs.set(editor, Reflect.get(editor, "codec"));
              }
              assign(editor, { codec: tokenInput.codec });
            } else if (previousCodecs.has(editor)) {
              assign(editor, { codec: previousCodecs.get(editor) });
              previousCodecs.delete(editor);
            }
          }
          assign(editor, {
            controller: tokenInput.controller,
            submitShortcut: tokenInput.submitShortcut,
            disabled: tokenInput.disabled,
            renderToken,
          });
          api.connectInput();
          const triggerMenu = el.querySelector("kind-composer-trigger-menu");
          const menu = triggerMenu?.querySelector("ui-trigger-menu");
          if (menu) {
            const { triggers, controller, editor } = api.partState.triggerMenu(state);
            drawTriggerParts(menu, state.triggerCategory);
            assign(menu, { triggers, controller, editor });
            drawTriggerRows(menu, api.triggerRow, triggerMenu?.renderItem);
          }
          const { controller, open, items } = api.partState.sendMenu(state);
          assign(el.querySelector("kind-composer-send-menu ui-menu"), { controller, open });
          const steer = el.querySelector("kind-composer-steer > button");
          if (steer && !steer.firstChild) owned.add(steer);
          if (steer && owned.has(steer)) write(steer, api.partState.steer(state).label);
          const trigger = el.querySelector("kind-composer-send-menu-trigger > ui-menu-trigger");
          const triggerProps = api.partState.sendMenuTrigger(state);
          trigger?.toggleAttribute("disabled", triggerProps.disabled);
          const chevron = trigger?.querySelector("button");
          if (chevron && chevron.ariaLabel !== triggerProps["aria-label"])
            chevron.ariaLabel = triggerProps["aria-label"];
          const content = el.querySelector("kind-composer-send-menu ui-menu-content");
          if (content) drawSendItems(content, items);
          for (const controls of el.querySelectorAll("kind-composer-controls"))
            drawControls(controls, state.controlsFit);
          drawAttachments();
        };
        draw();
        const unsubscribe = instance.subscribe(draw);
        // Content added after the composer connects, like a framework's conditional markup, needs its props too.
        const arrivals = new MutationObserver((records) => {
          if (records.some((record) => [...record.addedNodes].some((node) => node instanceof Element)))
            draw();
        });
        arrivals.observe(el, { childList: true, subtree: true });
        return () => {
          if (attachmentPart) drawAttachmentParts.delete(attachmentPart);
          unsubscribe();
          arrivals.disconnect();
        };
      },
    },
    input: { tag: "kind-composer-input", properties: ["tokenKinds"] },
    "length-alert": "kind-composer-length-alert",
    "trigger-menu": { tag: "kind-composer-trigger-menu", properties: ["renderItem"] },
    "trigger-heading": "kind-composer-trigger-heading",
    "trigger-back": "kind-composer-trigger-back",
    attachments: {
      tag: "kind-composer-attachments",
      changed: (part) => drawAttachmentParts.get(part)?.(),
    },
    submit: { tag: "kind-composer-submit", target: wrappedButton, display: "contents" },
    steer: { tag: "kind-composer-steer", target: wrappedButton, display: "contents" },
    "send-menu": "kind-composer-send-menu",
    "send-menu-trigger": { tag: "kind-composer-send-menu-trigger", display: "contents" },
    controls: "kind-composer-controls",
    "controls-more": { tag: "kind-composer-controls-more", display: "contents" },
    stop: { tag: "kind-composer-stop", target: wrappedButton, display: "contents" },
    restored: "kind-composer-restored",
    discard: { tag: "kind-composer-discard", target: wrappedButton, display: "contents" },
    stash: { tag: "kind-composer-stash", target: wrappedButton, display: "contents" },
    "restore-stash": { tag: "kind-composer-restore-stash", target: wrappedButton, display: "contents" },
  });
}

export type KindComposerEvents = {
  valuechange: UiChangeEvent<ComposerDraft, ComposerValueChangeReason>;
  composersubmit: CustomEvent<{ value: ComposerDraft } & Pick<UiActionDetail, "waitUntil">>;
  stop: CustomEvent<{ value: undefined }>;
  composersteer: CustomEvent<
    { value: ComposerDraft } & ComposerSteerDetails & Pick<UiActionDetail, "waitUntil">
  >;
};

export interface KindComposerElement
  extends UiElement<KindComposerEvents>,
    AttributeProperties<
      typeof composerPrimitive,
      | "api"
      | "commands"
      | "defaultValue"
      | "draftStorage"
      | "editor"
      | "history"
      | "mentions"
      | "sendShortcuts"
      | "triggers"
      | "upload"
      | "value"
    > {
  canStop: boolean;
  /** Whether Send shows beside Stop while `running`, firing `composersteer` with `detail.mode`. */
  canSteer: boolean;
  get value(): ComposerDraft;
  set value(value: ComposerDraft | string);
  defaultValue?: ComposerOptions["defaultValue"];
  mentions?: ComposerOptions["mentions"];
  triggers?: ComposerOptions["triggers"];
  commands?: ComposerOptions["commands"];
  history?: ComposerOptions["history"];
  draftStorage?: ComposerOptions["draftStorage"];
  editor?: ComposerOptions["editor"];
  sendShortcuts?: ComposerOptions["sendShortcuts"];
  upload?: ComposerOptions["upload"];
  api: Pick<
    ComposerApi,
    | "getValue"
    | "setValue"
    | "appendText"
    | "insertText"
    | "focusEditor"
    | "getSelection"
    | "insertToken"
    | "removeAttachment"
    | "submit"
  >;
}

export interface KindComposerTriggerMenuElement extends HTMLElement {
  /** Set before opening the menu to replace the contents of each suggestion. */
  renderItem?: (item: ComposerTriggerRow) => Node;
}

export interface KindComposerInputElement extends HTMLElement {
  /** Set before inserting tokens to customize the contents of each chip. */
  tokenKinds?: ComposerTokenKinds<Node>;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-composer": KindComposerElement;
    "kind-composer-input": KindComposerInputElement;
    "kind-composer-trigger-menu": KindComposerTriggerMenuElement;
    "kind-composer-trigger-heading": HTMLElement;
    "kind-composer-trigger-back": HTMLElement;
    "kind-composer-attachments": UiPartElement<
      typeof composerPrimitive,
      "attachments",
      never,
      "items" | "onRemove" | "onRetry"
    >;
    "kind-composer-submit": HTMLElement;
    "kind-composer-stash": HTMLElement;
    "kind-composer-restore-stash": HTMLElement;
    "kind-composer-steer": HTMLElement;
    "kind-composer-send-menu": HTMLElement;
    "kind-composer-send-menu-trigger": HTMLElement;
    "kind-composer-controls": HTMLElement;
    "kind-composer-controls-more": HTMLElement;
    "kind-composer-stop": HTMLElement;
    "kind-composer-restored": HTMLElement;
    "kind-composer-discard": HTMLElement;
  }
}
