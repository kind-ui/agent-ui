import "@ui-sdk/web/avatar";
import {
  durationLabel,
  type MessageApi,
  type MessageAvatarState,
  type MessageBranchChangeReason,
  type MessageDeliveryDetails,
  type MessageMoreItem,
  type MessageOptions,
  type MessageOutcomeDetails,
  type MessageRegenerateContentState,
  type MessageState,
  messageDeliveryText,
  messageOutcomeText,
  messagePrimitive,
  messageRetryText,
  retryReason,
  WORDS,
} from "@kind-ui/agent-ui/core";
import { createParts, type UiActionDetail, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type {
  AttributeProperties,
  UiChangeEvent,
  UiDetailedChangeEvent,
  UiElement,
} from "@ui-sdk/web/events";
import {
  defineInternalMenu,
  drawMenuItemContent,
  menuElement as element,
  placeMenuChild as place,
} from "./internal/menu.js";

type RegenerateOption = MessageRegenerateContentState["options"][number];

const HEADER = `<kind-message-author></kind-message-author><kind-message-time><time></time></kind-message-time><kind-message-duration></kind-message-duration>`;
const EDIT_ACTIONS = `<kind-message-edit-note></kind-message-edit-note><kind-message-edit-cancel><button>Cancel</button></kind-message-edit-cancel><kind-message-edit-save><button>Save</button></kind-message-edit-save>`;
const DELIVERY = `<kind-message-delivery-text></kind-message-delivery-text><kind-message-withdraw><button></button></kind-message-withdraw><kind-message-resend><button></button></kind-message-resend>`;
const RETRYING = `<kind-message-retrying-icon></kind-message-retrying-icon><span><kind-message-retrying-reason></kind-message-retrying-reason> <kind-message-retrying-text></kind-message-retrying-text></span><kind-message-retry-now><button></button></kind-message-retry-now><kind-message-cancel-retry><button></button></kind-message-cancel-retry>`;
const READ_ALOUD = `<ui-toolbar-button><button></button></ui-toolbar-button>`;
const OUTCOME = `<kind-message-outcome-icon></kind-message-outcome-icon><kind-message-outcome-text></kind-message-outcome-text><kind-message-retry><button>Retry</button></kind-message-retry><kind-message-continue><button>Continue</button></kind-message-continue>`;

// Header, outcome and text parts this element filled in. A part someone wrote into keeps what they wrote, as
// React's children do. Kept across instances, because UI SDK rebuilds one when the element returns to the page.
const filled = new WeakSet<Element>();
/** No elements and no text, so a part written across lines counts as empty. */
const empty = (part: Element) => !part.firstElementChild && !part.textContent?.trim();
const claim = (part: Element | null | undefined): part is Element => {
  if (!part || !(filled.has(part) || empty(part))) return false;
  filled.add(part);
  return true;
};
const fill = (part: Element | null | undefined, text: string) => {
  if (claim(part) && part.textContent !== text) part.textContent = text;
};

/** Fills an empty avatar part with a UI SDK Avatar of the author, and keeps the one it wrote current. */
const drawAvatar = (part: Element, { name, initials, src }: MessageAvatarState) => {
  if (!name) {
    if (filled.has(part)) part.replaceChildren();
    return;
  }
  if (!claim(part)) return;
  const document = part.ownerDocument;
  let avatar = part.querySelector("ui-avatar");
  if (!avatar) {
    avatar = document.createElement("ui-avatar");
    avatar.append(document.createElement("ui-avatar-fallback"));
    part.replaceChildren(avatar);
  }
  let image = avatar.querySelector(":scope > img");
  if (src) {
    if (!image) {
      image = document.createElement("img");
      image.setAttribute("alt", "");
      avatar.prepend(image);
    }
    if (image.getAttribute("src") !== src) image.setAttribute("src", src);
  } else image?.remove();
  const fallback = avatar.querySelector("ui-avatar-fallback");
  if (fallback && fallback.textContent !== initials) fallback.textContent = initials;
};

/** Writes the header, avatar and outcome parts of `el`, filling in any written empty. */
const drawDetails = (el: Element, api: MessageApi, state: MessageState) => {
  const own = (selector: string) =>
    [...el.querySelectorAll(selector)].filter((part) => part.closest("kind-message") === el);
  for (const part of own("kind-message-header")) if (claim(part) && !part.firstChild) part.innerHTML = HEADER;
  for (const part of own("kind-message-outcome"))
    if (claim(part) && !part.firstChild) part.innerHTML = OUTCOME;
  for (const part of own("kind-message-delivery")) if (claim(part) && empty(part)) part.innerHTML = DELIVERY;
  for (const part of own("kind-message-retrying")) if (claim(part) && empty(part)) part.innerHTML = RETRYING;
  for (const part of own("kind-message-withdraw > button")) fill(part, WORDS.withdraw);
  for (const part of own("kind-message-retry-now > button")) fill(part, WORDS.retryNow);
  for (const part of own("kind-message-resend > button")) fill(part, "Retry");
  for (const part of own("kind-message-cancel-retry > button")) fill(part, "Cancel");
  for (const part of own("kind-message-delivery-text")) fill(part, messageDeliveryText(state.delivery));
  for (const part of own("kind-message-retrying-reason")) fill(part, retryReason(state.retryReason));
  for (const part of own("kind-message-retrying-text")) fill(part, messageRetryText(state));
  // An editor written without Cancel and Save gets them after it.
  if (!own("kind-message-edit-actions").length)
    own("kind-message-editor")[0]?.after(el.ownerDocument.createElement("kind-message-edit-actions"));
  for (const part of own("kind-message-edit-actions"))
    if (claim(part) && !part.firstChild) part.innerHTML = EDIT_ACTIONS;
  for (const part of own("kind-message-edit-note")) fill(part, state.editNote);
  for (const part of own("kind-message-read-aloud")) {
    if (!claim(part)) continue;
    if (!part.firstChild) part.innerHTML = READ_ALOUD;
    const button = part.querySelector("button");
    const label = state.speaking ? "Stop reading" : "Read aloud";
    if (button && button.ariaLabel !== label) button.ariaLabel = label;
  }
  for (const part of own("kind-message-avatar")) drawAvatar(part, api.avatarState(state));
  for (const part of own("kind-message-author")) fill(part, state.author?.name ?? "");
  const { label } = api.timeState(state);
  for (const part of own("kind-message-time > time")) fill(part, label);
  for (const part of own("kind-message-duration"))
    fill(part, durationLabel(state.durationSeconds, state.locale));
  for (const part of own("kind-message-outcome-text")) fill(part, messageOutcomeText(state));
};

// Parts the root fills in, so one written after it connected is drawn too.
const ARRIVALS = "kind-message-regenerate-content, kind-message-more-content, kind-message-read-aloud";

// Contents this element filled in, and so draws the rows of. A content someone wrote keeps its rows, as React's
// children do. Kept across instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();
const drawn = new WeakMap<Element, MessageRegenerateContentState | readonly MessageMoreItem[]>();

/**
 * Draws a level's rows into `parent` (a separator after `first`, when given), reusing each row's element by its `id`
 * and moving only what is out of place, so a person's focus and highlight survive a change of options.
 */
const drawLevel = (parent: Element, options: RegenerateOption[], first?: RegenerateOption) => {
  const document = parent.ownerDocument;
  const rows = new Map<string, Element>();
  for (const row of parent.querySelectorAll(":scope > [data-row]"))
    rows.set(row.getAttribute("data-row") ?? "", row);
  const drawRow = (option: RegenerateOption) => {
    let el = rows.get(option.id);
    rows.delete(option.id);
    const opens = option.items !== undefined;
    if (el && (el.localName === "ui-menu-sub") !== opens) el = undefined;
    if (!option.items) {
      el ??= element(document, "ui-menu-item", { "data-row": option.id });
      el.setAttribute("value", option.id);
      el.setAttribute("label", option.label);
      drawMenuItemContent(el, option);
      return el;
    }
    if (!el) {
      el = element(document, "ui-menu-sub", { "data-row": option.id });
      el.append(element(document, "ui-menu-sub-trigger"), element(document, "ui-menu-sub-content"));
    }
    const trigger = el.querySelector(":scope > ui-menu-sub-trigger");
    if (trigger)
      drawMenuItemContent(trigger, option, [element(document, "span", { "data-menu-chevron": "" })]);
    const sub = el.querySelector(":scope > ui-menu-sub-content");
    if (sub) drawLevel(sub, option.items);
    return el;
  };
  const wanted = first
    ? [
        drawRow(first),
        parent.querySelector(":scope > ui-menu-separator") ?? element(document, "ui-menu-separator"),
      ]
    : [];
  for (const option of options) wanted.push(drawRow(option));
  let previous: Element | null = null;
  for (const child of wanted) {
    place(parent, child, previous ? previous.nextElementSibling : parent.firstElementChild);
    previous = child;
  }
  const kept = new Set(wanted);
  for (const child of [...parent.children]) if (!kept.has(child)) child.remove();
};

/**
 * The `can-regenerate`, `can-edit`, `can-retry`, `can-continue`, `can-withdraw`, `can-resend`, `can-retry-now` and
 * `can-cancel-retry` attributes offer those actions. Callbacks are events: `regenerate`, `edit`, `branchchange`,
 * `messagecopy`, `retry`, `continue`, `withdraw`, `resend`, `retrynow` and `cancelretry` (call
 * `event.detail.waitUntil(promise)` to keep one pending). `retry` is a property. An empty `kind-message-delivery` or
 * `kind-message-retrying` fills itself in. Write each action as a wrapper around a toolbar button,
 * `<kind-message-copy><ui-toolbar-button><button aria-label="Copy">`, inside a
 * `<kind-internal-toolbar><ui-toolbar aria-label="Message actions">`, and the editor as
 * `<kind-message-editor><textarea hidden></textarea></kind-message-editor>`, which gets Cancel and Save after it in a
 * `kind-message-edit-actions` unless you write one: write yours `hidden`, holding an empty
 * `<kind-message-edit-note></kind-message-edit-note>` (it shows the `editNote`), then
 * `<kind-message-edit-cancel><button>Cancel</button></kind-message-edit-cancel>` and its Save twin.
 *
 * With `regenerateOptions` (a property), write Regenerate as a menu whose trigger is the toolbar button:
 * `<kind-message-regenerate><kind-internal-menu><ui-menu>` holding
 * `<kind-message-regenerate-trigger><ui-toolbar-button><ui-menu-trigger><button aria-label="Regenerate">` and
 * `<kind-message-regenerate-content><ui-menu-content data-agent-hidden>`, which gets the rows while empty. The
 * `regenerate` event's `detail.optionId` is the option chosen.
 *
 * With `markdown`, or `can-download-chat` (event `downloadchat`), write More the same way:
 * `<kind-message-more><kind-internal-menu><ui-menu>` holding
 * `<kind-message-more-trigger><ui-toolbar-button><ui-menu-trigger><button aria-label="More actions">` and
 * `<kind-message-more-content><ui-menu-content data-agent-hidden>`, which gets the rows while empty, once the menu
 * first opens.
 *
 * With `speech` (a property), an empty `<kind-message-read-aloud>` in the toolbar fills itself with a toolbar button
 * named "Read aloud", or "Stop reading" while it reads; a press toggles it.
 */
export function defineMessage(): void {
  if (customElements.get("kind-message")) return;
  defineInternalMenu();
  createParts(messagePrimitive, {
    root: {
      tag: "kind-message",
      kinds: {
        canRegenerate: "boolean",
        canEdit: "boolean",
        canRetry: "boolean",
        canContinue: "boolean",
        canWithdraw: "boolean",
        canResend: "boolean",
        canRetryNow: "boolean",
        canCancelRetry: "boolean",
        canDownloadChat: "boolean",
      },
      // Without the attribute the callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => {
        const m = el as KindMessageElement;
        return {
          ...(!m.canRegenerate && { onRegenerate: undefined }),
          ...(!m.canEdit && { onEdit: undefined }),
          ...(!m.canRetry && { onRetry: undefined }),
          ...(!m.canContinue && { onContinue: undefined }),
          ...(!m.canWithdraw && { onWithdraw: undefined }),
          ...(!m.canResend && { onResend: undefined }),
          ...(!m.canRetryNow && { onRetryNow: undefined }),
          ...(!m.canCancelRetry && { onCancelRetry: undefined }),
          ...(!m.canDownloadChat && { onDownloadChat: undefined }),
        };
      },
      events: { onCopy: "messagecopy" },
      api: ["copy"],
      render: (el, instance) => {
        const api = instance.api as MessageApi;
        const draw = () => {
          const state = instance.get() as MessageState;
          drawDetails(el, api, state);
          for (const part of el.querySelectorAll("kind-message-regenerate")) {
            if (part.closest("kind-message") !== el) continue;
            // Controlled even without options, when the menu stays closed.
            const props = api.regenerateMenu.partState.menu(state);
            const menu = part.querySelector("ui-menu");
            if (menu) {
              if (menu.controller !== props.controller) menu.controller = props.controller;
              if (menu.presentation !== props.presentation) menu.presentation = props.presentation;
              if (menu.open !== props.open) menu.open = props.open;
            }
            const content = part.querySelector("kind-message-regenerate-content > ui-menu-content");
            if (!content) continue;
            const rows = api.regenerateContentState(state);
            // A content written empty fills itself in, as React's bare `MessageRegenerateContent` does.
            if (!content.firstChild) owned.add(content);
            if (owned.has(content) && drawn.get(content) !== rows) {
              drawn.set(content, rows);
              if (rows.options.length) drawLevel(content, rows.options, rows.tryAgain);
              else content.replaceChildren();
            }
          }
          for (const part of el.querySelectorAll<HTMLElementTagNameMap["ui-menu-content"]>(
            "kind-message-more-content > ui-menu-content",
          )) {
            if (part.closest("kind-message") !== el) continue;
            const { items, opened } = api.moreState(state);
            if (!part.firstChild) owned.add(part);
            if (!owned.has(part)) continue;
            // Rows are drawn once the menu first opens, so a message that never opens it holds none. Until then the
            // content stays bound while closed, as React's `keepMounted` one does, so its mark keeps Menu out of the
            // agent snapshot.
            if (!part.keepMounted) part.keepMounted = true;
            if (!opened || drawn.get(part) === items) continue;
            drawn.set(part, items);
            part.replaceChildren(
              ...items.map((item) => {
                const row = element(part.ownerDocument, "ui-menu-item", {
                  value: item.value,
                  label: item.label,
                });
                drawMenuItemContent(row, item);
                return row;
              }),
            );
          }
        };
        draw();
        const unsubscribe = instance.subscribe(draw);
        // A part written after the root connected, like a toolbar added once the message settles.
        const arrivals = new MutationObserver((records) => {
          const arrived = records.some((record) =>
            [...record.addedNodes].some(
              (node) => node instanceof Element && (node.matches(ARRIVALS) || node.querySelector(ARRIVALS)),
            ),
          );
          if (arrived) draw();
        });
        arrivals.observe(el, { childList: true, subtree: true });
        return () => {
          unsubscribe();
          arrivals.disconnect();
        };
      },
    },
    avatar: "kind-message-avatar",
    content: "kind-message-content",
    editor: { tag: "kind-message-editor", target: wrappedChild("textarea"), display: "contents" },
    "edit-actions": "kind-message-edit-actions",
    "edit-note": "kind-message-edit-note",
    "edit-cancel": { tag: "kind-message-edit-cancel", target: wrappedButton, display: "contents" },
    "edit-save": { tag: "kind-message-edit-save", target: wrappedButton, display: "contents" },
    toolbar: "kind-message-toolbar",
    copy: { tag: "kind-message-copy", display: "contents" },
    "read-aloud": { tag: "kind-message-read-aloud", display: "contents" },
    regenerate: { tag: "kind-message-regenerate", display: "contents" },
    "regenerate-trigger": { tag: "kind-message-regenerate-trigger", display: "contents" },
    "regenerate-content": { tag: "kind-message-regenerate-content", display: "contents" },
    more: { tag: "kind-message-more", display: "contents" },
    "more-trigger": { tag: "kind-message-more-trigger", display: "contents" },
    "more-content": { tag: "kind-message-more-content", display: "contents" },
    edit: { tag: "kind-message-edit", display: "contents" },
    branch: "kind-message-branch",
    "branch-previous": { tag: "kind-message-branch-previous", target: wrappedButton, display: "contents" },
    "branch-label": "kind-message-branch-label",
    "branch-next": { tag: "kind-message-branch-next", target: wrappedButton, display: "contents" },
    header: "kind-message-header",
    author: "kind-message-author",
    time: { tag: "kind-message-time", target: wrappedChild("time"), display: "contents" },
    duration: "kind-message-duration",
    outcome: "kind-message-outcome",
    "outcome-icon": "kind-message-outcome-icon",
    "outcome-text": "kind-message-outcome-text",
    retry: { tag: "kind-message-retry", target: wrappedButton, display: "contents" },
    continue: { tag: "kind-message-continue", target: wrappedButton, display: "contents" },
    delivery: "kind-message-delivery",
    "delivery-text": "kind-message-delivery-text",
    withdraw: { tag: "kind-message-withdraw", target: wrappedButton, display: "contents" },
    resend: { tag: "kind-message-resend", target: wrappedButton, display: "contents" },
    retrying: "kind-message-retrying",
    "retrying-icon": "kind-message-retrying-icon",
    "retrying-reason": "kind-message-retrying-reason",
    "retrying-text": "kind-message-retrying-text",
    "retry-now": { tag: "kind-message-retry-now", target: wrappedButton, display: "contents" },
    "cancel-retry": { tag: "kind-message-cancel-retry", target: wrappedButton, display: "contents" },
  });
}

export type KindMessageEvents = {
  branchchange: UiChangeEvent<number, MessageBranchChangeReason>;
  messagecopy: UiDetailedChangeEvent<string, Parameters<NonNullable<MessageOptions["onCopy"]>>[1]>;
  regenerate: UiDetailedChangeEvent<string, Parameters<NonNullable<MessageOptions["onRegenerate"]>>[1]>;
  edit: UiDetailedChangeEvent<string, Parameters<NonNullable<MessageOptions["onEdit"]>>[1]>;
  retry: CustomEvent<MessageOutcomeDetails & Pick<UiActionDetail, "waitUntil">>;
  continue: CustomEvent<MessageOutcomeDetails & Pick<UiActionDetail, "waitUntil">>;
  withdraw: CustomEvent<MessageDeliveryDetails & Pick<UiActionDetail, "waitUntil">>;
  resend: CustomEvent<MessageDeliveryDetails & Pick<UiActionDetail, "waitUntil">>;
  retrynow: CustomEvent<MessageDeliveryDetails & Pick<UiActionDetail, "waitUntil">>;
  cancelretry: CustomEvent<MessageDeliveryDetails & Pick<UiActionDetail, "waitUntil">>;
  downloadchat: CustomEvent<{ value: undefined }>;
};

export interface KindMessageElement
  extends UiElement<KindMessageEvents>,
    AttributeProperties<typeof messagePrimitive, "api" | "regenerateOptions" | "author" | "retry"> {
  /** Reads the message out loud: `createSpeechSynthesis()`, or your own `{ speak(text, signal) }`. */
  speech?: MessageOptions["speech"];
  /** The retry in progress: `{ attempt, maxAttempts?, retryAfter?, reason? }`. */
  retry?: MessageOptions["retry"];
  /** Who wrote it: `{ id, name, avatarUrl? }`. */
  author?: MessageOptions["author"];
  /**
   * An option's `icon` is an image URL, or an element (such as an `svg`) copied into its row. A copy keeps the
   * element's ids, so pass an icon that uses `defs` (gradients, masks) as an image URL.
   */
  regenerateOptions?: (Omit<NonNullable<MessageOptions["regenerateOptions"]>[number], "icon" | "items"> & {
    icon?: string | Element;
    items?: NonNullable<KindMessageElement["regenerateOptions"]>;
  })[];
  canRegenerate: boolean;
  canEdit: boolean;
  canRetry: boolean;
  canContinue: boolean;
  canWithdraw: boolean;
  canResend: boolean;
  canRetryNow: boolean;
  canCancelRetry: boolean;
  canDownloadChat: boolean;
  api: Pick<MessageApi, "copy">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-message": KindMessageElement;
    "kind-message-avatar": HTMLElement;
    "kind-message-content": HTMLElement;
    "kind-message-editor": HTMLElement;
    "kind-message-edit-actions": HTMLElement;
    "kind-message-edit-note": HTMLElement;
    "kind-message-edit-cancel": HTMLElement;
    "kind-message-edit-save": HTMLElement;
    "kind-message-toolbar": HTMLElement;
    "kind-message-copy": HTMLElement;
    "kind-message-read-aloud": HTMLElement;
    "kind-message-regenerate": HTMLElement;
    "kind-message-regenerate-trigger": HTMLElement;
    "kind-message-regenerate-content": HTMLElement;
    "kind-message-more": HTMLElement;
    "kind-message-more-trigger": HTMLElement;
    "kind-message-more-content": HTMLElement;
    "kind-message-edit": HTMLElement;
    "kind-message-branch": HTMLElement;
    "kind-message-branch-previous": HTMLElement;
    "kind-message-branch-label": HTMLElement;
    "kind-message-branch-next": HTMLElement;
    "kind-message-header": HTMLElement;
    "kind-message-author": HTMLElement;
    "kind-message-time": HTMLElement;
    "kind-message-duration": HTMLElement;
    "kind-message-outcome": HTMLElement;
    "kind-message-outcome-icon": HTMLElement;
    "kind-message-outcome-text": HTMLElement;
    "kind-message-retry": HTMLElement;
    "kind-message-continue": HTMLElement;
    "kind-message-delivery": HTMLElement;
    "kind-message-delivery-text": HTMLElement;
    "kind-message-withdraw": HTMLElement;
    "kind-message-resend": HTMLElement;
    "kind-message-retrying": HTMLElement;
    "kind-message-retrying-icon": HTMLElement;
    "kind-message-retrying-reason": HTMLElement;
    "kind-message-retrying-text": HTMLElement;
    "kind-message-retry-now": HTMLElement;
    "kind-message-cancel-retry": HTMLElement;
  }
}
