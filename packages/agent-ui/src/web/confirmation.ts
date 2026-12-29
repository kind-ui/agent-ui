import {
  type ApprovalPartState,
  type ConfirmationApi,
  type ConfirmationCallback,
  type ConfirmationDecision,
  type ConfirmationMoreApi,
  type ConfirmationMoreOptions,
  type ConfirmationMoreState,
  type ConfirmationOptions,
  type ConfirmationState,
  codeSpans,
  confirmationMeta,
  confirmationMorePrimitive,
  confirmationPrimitive,
  WORDS,
} from "@kind-ui/agent-ui/core";
import type { ActionDetails } from "@ui-sdk/core";
import { createParts, type UiActionDetail, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";
import { defineInternalMenu, menuElement, placeMenuChild } from "./internal/menu.js";
import { defineInternalTextarea } from "./internal/textarea.js";

const PENDING_MARK = `<span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true"></span>`;
const DEFAULT_PARTS = `<kind-confirmation-title></kind-confirmation-title><kind-confirmation-meta></kind-confirmation-meta><kind-confirmation-risk><kind-confirmation-risk-icon></kind-confirmation-risk-icon><span data-confirmation-risk-text></span></kind-confirmation-risk><kind-confirmation-reason><kind-internal-textarea><ui-textarea><textarea placeholder="Add a reason (optional)" rows="2"></textarea></ui-textarea></kind-internal-textarea></kind-confirmation-reason><kind-confirmation-body></kind-confirmation-body><kind-confirmation-choices><kind-confirmation-cancel><button>Cancel</button></kind-confirmation-cancel><kind-confirmation-deny><button>${PENDING_MARK}<span data-kind-label></span></button></kind-confirmation-deny><kind-confirmation-always><button>${PENDING_MARK}<span data-kind-label></span></button></kind-confirmation-always><kind-confirmation-approve><button>${PENDING_MARK}<span data-kind-label></span></button></kind-confirmation-approve><kind-confirmation-more><kind-confirmation-more-menu></kind-confirmation-more-menu></kind-confirmation-more><kind-confirmation-error>${WORDS.notSentRetry}</kind-confirmation-error></kind-confirmation-choices><kind-confirmation-detail></kind-confirmation-detail><kind-confirmation-note></kind-confirmation-note><kind-confirmation-outcome><kind-confirmation-outcome-icon></kind-confirmation-outcome-icon><span data-confirmation-label></span> <span data-confirmation-reason></span><kind-confirmation-byline><time></time></kind-confirmation-byline></kind-confirmation-outcome>`;

// Parts this element wrote text into. A part someone wrote text into keeps it, as React's children do. Kept across
// instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();
const defaultChoices = new WeakSet<Element>();
type Movable = Element & { moveBefore?: (node: Node, child: Node | null) => void };

// The text each part was last filled with, backticks included.
const filled = new WeakMap<Element, string>();

// Writes text with its backticks as `code` elements.
const fill = (part: Element | null | undefined, text: string) => {
  if (!part || !(owned.has(part) || !part.textContent)) return;
  owned.add(part);
  if (filled.get(part) === text) return;
  filled.set(part, text);
  part.replaceChildren(
    ...codeSpans(text).map((piece, index) => {
      if (!(index % 2)) return piece;
      const code = document.createElement("code");
      code.textContent = piece;
      return code;
    }),
  );
};

// A button the host wrote takes its label as its text.
const label = (button: Element | null) => button?.querySelector("[data-kind-label]") ?? button;

const write = <Target extends object, Key extends keyof Target>(
  target: Target | null,
  key: Key,
  value: Target[Key],
) => {
  if (target && target[key] !== value) target[key] = value;
};

const DEFAULT_MORE_PARTS =
  '<kind-internal-menu><ui-menu><kind-confirmation-more-trigger><ui-menu-trigger><button type="button" data-agent-hidden>More options</button></ui-menu-trigger></kind-confirmation-more-trigger><kind-confirmation-more-content><ui-menu-content align="start" side-offset="6" data-agent-hidden></ui-menu-content></kind-confirmation-more-content></ui-menu></kind-internal-menu>';

function defineConfirmationMore(): void {
  if (customElements.get("kind-confirmation-more-menu")) return;
  defineInternalMenu();
  createParts(confirmationMorePrimitive, {
    root: {
      tag: "kind-confirmation-more-menu",
      properties: ["selectHandler"],
      options: (el) => ({ onSelect: (el as KindConfirmationMoreMenuElement).selectHandler }),
      render: (el, instance) => {
        if (!el.firstElementChild) el.innerHTML = DEFAULT_MORE_PARTS;
        const api = instance.api as ConfirmationMoreApi;
        const draw = () => {
          const state = instance.get() as ConfirmationMoreState;
          const menuState = api.partState.menu(state);
          const menu = el.querySelector("ui-menu");
          write(menu, "controller", menuState.controller);
          write(menu, "presentation", menuState.presentation);
          write(menu, "open", menuState.open);
          const content = el.querySelector("kind-confirmation-more-content > ui-menu-content");
          if (!content) return;
          const rows = new Map(
            [...content.querySelectorAll(":scope > ui-menu-item")].map((row) => [
              row.getAttribute("value") ?? "",
              row,
            ]),
          );
          let before: Element | null = content.firstElementChild;
          for (const option of state.options) {
            const row = rows.get(option.id) ?? menuElement(el.ownerDocument, "ui-menu-item");
            rows.delete(option.id);
            row.setAttribute("value", option.id);
            row.setAttribute("label", option.label);
            row.toggleAttribute("disabled", option.disabled === true);
            if (row.textContent !== option.label) row.textContent = option.label;
            placeMenuChild(content, row, before);
            before = row.nextElementSibling;
          }
          for (const row of rows.values()) row.remove();
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    trigger: { tag: "kind-confirmation-more-trigger", display: "contents" },
    content: { tag: "kind-confirmation-more-content", display: "contents" },
  });
}

/** The `can-*` attributes that offer an approval's choices, as Confirmation's. */
export const APPROVAL_KINDS = {
  canApprove: "boolean",
  canDeny: "boolean",
  canAlwaysAllow: "boolean",
} as const;

export type ApprovalAttributes = { canApprove: boolean; canDeny: boolean; canAlwaysAllow: boolean };

/** Leaves out each approval callback whose attribute is off; with it, `@ui-sdk/web` fills it in with an event. */
export const approvalOptions = ({ canApprove, canDeny, canAlwaysAllow }: ApprovalAttributes) => ({
  ...(!canApprove && { onApprove: undefined }),
  ...(!canDeny && { onDeny: undefined }),
  ...(!canAlwaysAllow && { onAlwaysAllow: undefined }),
});

/** Writes an approval part's props onto the `kind-confirmation` inside it, its callbacks as the handlers. */
export const writeApproval = (
  confirmation: KindConfirmationElement,
  { onApprove, onDeny, onAlwaysAllow, ...props }: ApprovalPartState,
): void => {
  const target = confirmation as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries({
    ...props,
    approveHandler: onApprove,
    denyHandler: onDeny,
    alwaysAllowHandler: onAlwaysAllow,
  }))
    if (target[key] !== value) target[key] = value;
};

/**
 * `<kind-confirmation label="Allow `search_docs`?">` fills in its title, meta, risk line, reason box, choices, detail
 * and outcome when it has no children. Set `approval` as a property. The `can-deny`, `can-always-allow` and
 * `can-approve` attributes show Deny, Always allow and Approve, which fire `deny`, `alwaysallow` and `approve` with
 * the decision as `detail.value`: call `event.detail.waitUntil(promise)` to keep the choices disabled until it
 * settles.
 */
export function defineConfirmation(): void {
  if (customElements.get("kind-confirmation")) return;
  defineInternalTextarea();
  defineConfirmationMore();
  createParts(confirmationPrimitive, {
    root: {
      tag: "kind-confirmation",
      kinds: { ...APPROVAL_KINDS, canDecide: "boolean" },
      // The handlers of a Tool, which offer the choices without the attributes.
      properties: ["approveHandler", "denyHandler", "alwaysAllowHandler"],
      // Without either, the callback is left out; with only the attribute, `@ui-sdk/web` fills it in with an event.
      options: (el) => {
        const confirmation = el as KindConfirmationElement;
        const { approveHandler, denyHandler, alwaysAllowHandler } = confirmation;
        return {
          ...approvalOptions(confirmation),
          ...(!confirmation.canDecide && { onDecision: undefined }),
          ...(approveHandler && { onApprove: approveHandler }),
          ...(denyHandler && { onDeny: denyHandler }),
          ...(alwaysAllowHandler && { onAlwaysAllow: alwaysAllowHandler }),
        };
      },
      render: (el, instance) => {
        if (!el.firstElementChild) {
          el.innerHTML = DEFAULT_PARTS;
          const choices = el.querySelector("kind-confirmation-choices");
          if (choices) defaultChoices.add(choices);
        }
        const api = instance.api as ConfirmationApi;
        const draw = () => {
          const state = instance.get() as ConfirmationState;
          fill(el.querySelector("kind-confirmation-title"), state.title ?? "");
          // Reads the live `deadline`, as React's meta part does.
          fill(el.querySelector("kind-confirmation-meta"), confirmationMeta(state));
          fill(
            el.querySelector("kind-confirmation-risk [data-confirmation-risk-text]"),
            state.riskText ?? "",
          );
          fill(label(el.querySelector("kind-confirmation-approve button")), state.approveLabel);
          fill(label(el.querySelector("kind-confirmation-always button")), state.alwaysLabel);
          fill(label(el.querySelector("kind-confirmation-deny button")), state.denyLabel);
          const choices = el.querySelector("kind-confirmation-choices");
          if (choices) {
            const parts = [...choices.querySelectorAll(":scope > kind-confirmation-option")];
            if (defaultChoices.has(choices)) {
              const byId = new Map(parts.map((part) => [part.getAttribute("value"), part]));
              const ids = new Set(state.inlineDecisionOptions.map((option) => option.id));
              for (const [id, part] of byId) if (id === null || !ids.has(id)) part.remove();
              let before: Element | null =
                choices.querySelector("kind-confirmation-more") ??
                choices.querySelector("kind-confirmation-error");
              for (const option of [...state.inlineDecisionOptions].reverse()) {
                const part = byId.get(option.id) ?? document.createElement("kind-confirmation-option");
                if (!part.firstElementChild) {
                  part.setAttribute("value", option.id);
                  part.innerHTML = `<button>${PENDING_MARK}<span data-kind-label></span></button>`;
                }
                fill(label(part.querySelector("button")), option.label);
                if (part.nextElementSibling !== before || part.parentElement !== choices) {
                  const list: Movable = choices;
                  if (list.moveBefore && part.isConnected) list.moveBefore(part, before);
                  else list.insertBefore(part, before);
                }
                before = part;
              }
            } else {
              for (const part of parts) {
                const option = state.decisionOptions.find(({ id }) => id === part.getAttribute("value"));
                fill(label(part.querySelector("button")), option?.label ?? "");
              }
            }
            const more = el.querySelector<KindConfirmationMoreMenuElement>(
              "kind-confirmation-more > kind-confirmation-more-menu",
            );
            write(more, "options", state.overflowDecisionOptions);
            write(more, "disabled", !state.actionable || state.pending || state.sent || state.disabled);
            write(more, "selectHandler", api.pressOption);
          }
          fill(el.querySelector("kind-confirmation-detail"), state.alwaysDetail ?? "");
          fill(el.querySelector("kind-confirmation-note"), state.disabledReason ?? "");
          const time = el.querySelector<HTMLTimeElement>("kind-confirmation-byline time");
          fill(time ?? el.querySelector("kind-confirmation-byline"), state.byline);
          if (state.decidedAt) write(time, "dateTime", state.decidedAt);
          else time?.removeAttribute("datetime");
          fill(el.querySelector("kind-confirmation-outcome [data-confirmation-label]"), state.outcome ?? "");
          fill(
            el.querySelector("kind-confirmation-outcome [data-confirmation-reason]"),
            state.outcomeReason ?? "",
          );
          const { controller, readOnly, label: reasonLabel } = api.reasonState(state);
          write(
            el.querySelector<Element & { controller?: unknown }>("kind-confirmation-reason ui-textarea"),
            "controller",
            controller,
          );
          write(
            el.querySelector<HTMLTextAreaElement>("kind-confirmation-reason textarea"),
            "readOnly",
            readOnly,
          );
          write(
            el.querySelector<HTMLTextAreaElement>("kind-confirmation-reason textarea"),
            "ariaLabel",
            reasonLabel,
          );
        };
        draw();
        const unsubscribe = instance.subscribe(draw);
        const arrivals = new MutationObserver((records) => {
          if (records.some((record) => [...record.addedNodes].some((node) => node instanceof Element)))
            draw();
        });
        arrivals.observe(el, { childList: true, subtree: true });
        return () => {
          unsubscribe();
          arrivals.disconnect();
        };
      },
    },
    title: "kind-confirmation-title",
    reason: "kind-confirmation-reason",
    choices: "kind-confirmation-choices",
    body: "kind-confirmation-body",
    more: "kind-confirmation-more",
    option: { tag: "kind-confirmation-option", target: wrappedButton, display: "contents" },
    meta: "kind-confirmation-meta",
    risk: "kind-confirmation-risk",
    "risk-icon": "kind-confirmation-risk-icon",
    approve: { tag: "kind-confirmation-approve", target: wrappedButton, display: "contents" },
    always: { tag: "kind-confirmation-always", target: wrappedButton, display: "contents" },
    deny: { tag: "kind-confirmation-deny", target: wrappedButton, display: "contents" },
    cancel: { tag: "kind-confirmation-cancel", target: wrappedButton, display: "contents" },
    error: "kind-confirmation-error",
    detail: "kind-confirmation-detail",
    outcome: "kind-confirmation-outcome",
    "outcome-icon": "kind-confirmation-outcome-icon",
    byline: "kind-confirmation-byline",
    note: "kind-confirmation-note",
  });
}

type DecisionEvent<Decision = ConfirmationDecision> = CustomEvent<
  { value: Decision } & ActionDetails & Pick<UiActionDetail, "waitUntil">
>;

export type KindConfirmationEvents = {
  approve: DecisionEvent;
  deny: DecisionEvent;
  alwaysallow: DecisionEvent;
  decision: DecisionEvent<Parameters<NonNullable<ConfirmationOptions["onDecision"]>>[0]>;
};

export interface KindConfirmationElement
  extends UiElement<KindConfirmationEvents>,
    AttributeProperties<typeof confirmationPrimitive, "approval" | "decisionOptions" | "focusFallback"> {
  canApprove: boolean;
  canDeny: boolean;
  canAlwaysAllow: boolean;
  canDecide: boolean;
  approval?: ConfirmationOptions["approval"];
  decisionOptions?: ConfirmationOptions["decisionOptions"];
  focusFallback?: ConfirmationOptions["focusFallback"];
  approveHandler?: ConfirmationCallback;
  denyHandler?: ConfirmationCallback;
  alwaysAllowHandler?: ConfirmationCallback;
}

export interface KindConfirmationMoreMenuElement
  extends UiElement<Record<never, never>>,
    AttributeProperties<typeof confirmationMorePrimitive, "api" | "options"> {
  options?: ConfirmationMoreOptions["options"];
  selectHandler?: ConfirmationMoreOptions["onSelect"];
  disabled: boolean;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-confirmation": KindConfirmationElement;
    "kind-confirmation-title": HTMLElement;
    "kind-confirmation-meta": HTMLElement;
    "kind-confirmation-risk": HTMLElement;
    "kind-confirmation-risk-icon": HTMLElement;
    "kind-confirmation-reason": HTMLElement;
    "kind-confirmation-choices": HTMLElement;
    "kind-confirmation-body": HTMLElement;
    "kind-confirmation-more": HTMLElement;
    "kind-confirmation-option": HTMLElement;
    "kind-confirmation-approve": HTMLElement;
    "kind-confirmation-always": HTMLElement;
    "kind-confirmation-deny": HTMLElement;
    "kind-confirmation-cancel": HTMLElement;
    "kind-confirmation-error": HTMLElement;
    "kind-confirmation-detail": HTMLElement;
    "kind-confirmation-outcome": HTMLElement;
    "kind-confirmation-outcome-icon": HTMLElement;
    "kind-confirmation-byline": HTMLElement;
    "kind-confirmation-note": HTMLElement;
    "kind-confirmation-more-menu": KindConfirmationMoreMenuElement;
    "kind-confirmation-more-trigger": HTMLElement;
    "kind-confirmation-more-content": HTMLElement;
  }
}
