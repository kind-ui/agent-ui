import {
  type ApprovalPartState,
  type ConfirmationApi,
  type ConfirmationCallback,
  type ConfirmationDecision,
  type ConfirmationOptions,
  type ConfirmationState,
  codeSpans,
  confirmationMeta,
  confirmationPrimitive,
  WORDS,
} from "@kind-ui/agent-ui/core";
import type { ActionDetails } from "@ui-sdk/core";
import { createParts, type UiActionDetail, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";
import { defineInternalMenu, menuElement, placeMenuChild } from "./internal/menu.js";
import { defineInternalTextarea } from "./internal/textarea.js";

const PENDING_MARK = `<span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true"></span>`;
const DEFAULT_PARTS = `<kind-confirmation-title></kind-confirmation-title><kind-confirmation-meta></kind-confirmation-meta><kind-confirmation-risk><kind-confirmation-risk-icon></kind-confirmation-risk-icon><span data-confirmation-risk-text></span></kind-confirmation-risk><kind-confirmation-reason><kind-internal-textarea><ui-textarea><textarea placeholder="Add a reason (optional)" rows="2"></textarea></ui-textarea></kind-internal-textarea></kind-confirmation-reason><kind-confirmation-choices><kind-confirmation-cancel><button>Cancel</button></kind-confirmation-cancel><kind-confirmation-deny><button>${PENDING_MARK}<span data-kind-label></span></button></kind-confirmation-deny><kind-confirmation-always><button>${PENDING_MARK}<span data-kind-label></span></button></kind-confirmation-always><kind-confirmation-approve><button>${PENDING_MARK}<span data-kind-label></span></button></kind-confirmation-approve><kind-confirmation-error>${WORDS.notSentRetry}</kind-confirmation-error></kind-confirmation-choices><kind-confirmation-detail></kind-confirmation-detail><kind-confirmation-note></kind-confirmation-note><kind-confirmation-outcome><kind-confirmation-outcome-icon></kind-confirmation-outcome-icon><span data-confirmation-label></span> <span data-confirmation-reason></span><kind-confirmation-byline><time></time></kind-confirmation-byline></kind-confirmation-outcome>`;

// Parts this element wrote text into. A part someone wrote text into keeps it, as React's children do. Kept across
// instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();
const defaultChoices = new WeakSet<Element>();
const OVERFLOW_PARTS = `<kind-internal-menu><ui-menu><ui-menu-trigger data-menu-part="trigger" focusable-when-disabled><button data-kind-button="ghost" data-agent-hidden="">More options</button></ui-menu-trigger><ui-menu-content></ui-menu-content></ui-menu></kind-internal-menu>`;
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
  defineInternalMenu();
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
          if (choices) {
            defaultChoices.add(choices);
            choices.insertBefore(
              el.ownerDocument.createElement("kind-confirmation-overflow"),
              choices.querySelector("kind-confirmation-error"),
            );
          }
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
              const options = api.choiceOptions(state);
              const ids = new Set(options.map((option) => option.id));
              for (const [id, part] of byId) if (id === null || !ids.has(id)) part.remove();
              let before: Element | null = choices.querySelector("kind-confirmation-overflow");
              for (const option of [...options].reverse()) {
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
            const overflow = el.querySelector("kind-confirmation-overflow");
            if (overflow && state.overflowOptions.length > 0) {
              if (!overflow.firstElementChild) overflow.innerHTML = OVERFLOW_PARTS;
              const {
                menu: { controller, presentation, open },
                options,
                disabled,
              } = api.overflowState(state);
              const menu = overflow.querySelector("ui-menu");
              write(menu, "controller", controller);
              write(menu, "presentation", presentation);
              write(menu, "open", open);
              overflow.querySelector("ui-menu-trigger")?.toggleAttribute("disabled", disabled);
              const content = menu?.querySelector("ui-menu-content");
              if (content) {
                const rows = new Map(
                  [...content.querySelectorAll(":scope > ui-menu-item")].map((item) => [
                    item.getAttribute("value"),
                    item,
                  ]),
                );
                const ids = new Set(options.map((option) => option.id));
                for (const [id, row] of rows) if (id === null || !ids.has(id)) row.remove();
                let before: Element | null = null;
                for (const option of [...options].reverse()) {
                  const item =
                    rows.get(option.id) ??
                    menuElement(el.ownerDocument, "ui-menu-item", { value: option.id });
                  item.toggleAttribute("disabled", Boolean(option.disabled));
                  item.toggleAttribute("data-destructive", option.variant === "danger");
                  if (option.warning) item.setAttribute("title", option.warning);
                  else item.removeAttribute("title");
                  fill(item, option.label);
                  placeMenuChild(content, item, before);
                  before = item;
                }
              }
            }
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
    body: "kind-confirmation-body",
    reason: "kind-confirmation-reason",
    choices: "kind-confirmation-choices",
    option: { tag: "kind-confirmation-option", target: wrappedButton, display: "contents" },
    overflow: "kind-confirmation-overflow",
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

declare global {
  interface HTMLElementTagNameMap {
    "kind-confirmation": KindConfirmationElement;
    "kind-confirmation-title": HTMLElement;
    "kind-confirmation-body": HTMLElement;
    "kind-confirmation-overflow": HTMLElement;
    "kind-confirmation-meta": HTMLElement;
    "kind-confirmation-risk": HTMLElement;
    "kind-confirmation-risk-icon": HTMLElement;
    "kind-confirmation-reason": HTMLElement;
    "kind-confirmation-choices": HTMLElement;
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
  }
}
