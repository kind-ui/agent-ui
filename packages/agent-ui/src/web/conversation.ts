import {
  type ConversationApi,
  type ConversationOptions,
  type ConversationRetryDetails,
  type ConversationState,
  type ConversationVisibleRange,
  conversationPrimitive,
  earlierLabel,
  elementMessages,
  type FollowController,
  type FollowMinimapOptions,
  followJumpPrimitive,
  followJumpText,
  followMinimapPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, type UiActionDetail, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiElement, UiPartElement } from "@ui-sdk/web/events";

const SKELETON_ROWS = "<span></span><span></span><span></span>";
const ERROR_PARTS = `<kind-conversation-error-icon></kind-conversation-error-icon><kind-conversation-error-text></kind-conversation-error-text><kind-conversation-retry><button>Retry</button></kind-conversation-retry>`;

const STATE_PARTS = /^kind-conversation-(skeleton|loading|error|error-text|earlier)$/;

// Parts this element wrote into, so it keeps them current while leaving a host's own content alone. Kept across
// instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();

const owns = (part: Element | null): part is Element => {
  if (!part || !(owned.has(part) || !part.firstChild)) return false;
  owned.add(part);
  return true;
};

const fill = (part: Element | null, html: string) => {
  if (owns(part) && !part.firstChild) part.innerHTML = html;
};

// One `kind-conversation-mark` per step, reused by its value, in order.
const drawMarks = (track: Element, steps: readonly number[]) => {
  const existing = new Map(
    [...track.querySelectorAll(":scope > kind-conversation-mark")].map((mark) => [
      mark.getAttribute("value"),
      mark,
    ]),
  );
  let previous: Element | null = null;
  for (const step of steps) {
    const value = String(step);
    let mark = existing.get(value);
    existing.delete(value);
    if (!mark) {
      mark = document.createElement("kind-conversation-mark");
      mark.setAttribute("value", value);
    }
    const before: Element | null = previous ? previous.nextElementSibling : track.firstElementChild;
    if (before !== mark) track.insertBefore(mark, before);
    previous = mark;
  }
  for (const mark of existing.values()) mark.remove();
};

const drawTurns = (track: Element, turns: readonly number[]) => {
  let rail = track.querySelector(":scope > kind-conversation-turn-rail");
  if (!rail) {
    if (!turns.length) return;
    rail = track.appendChild(document.createElement("kind-conversation-turn-rail"));
  }
  const existing = new Map([...rail.children].map((mark) => [mark.getAttribute("value"), mark]));
  const values = turns.map(String);
  const wanted = new Set(values);
  for (const [value, mark] of existing) if (value === null || !wanted.has(value)) mark.remove();
  let before = rail.firstElementChild;
  for (const [ordinal, value] of values.entries()) {
    const mark = existing.get(value) ?? document.createElement("kind-conversation-turn-mark");
    if (!mark.firstChild) mark.append(document.createElement("button"));
    if (!mark.hasAttribute("value")) mark.setAttribute("value", value);
    const label = String(ordinal + 1);
    if (mark.getAttribute("ordinal") !== label) mark.setAttribute("ordinal", label);
    if (mark !== before) rail.insertBefore(mark, before);
    before = mark.nextElementSibling;
  }
};

/**
 * With `virtualize`, render a `<kind-conversation-row value index>` for each row of the root's
 * `rowschange` event (`detail.value`), starting from `element.api.getRows()`. Write the jump control as
 * `<kind-conversation-jump><button hidden></button></kind-conversation-jump>`, and the empty, skeleton,
 * loading and error parts with `hidden` unless their state shows, so none shows before the elements
 * upgrade; the primitive writes the button's text. An empty `kind-conversation-skeleton`,
 * `kind-conversation-loading`, `kind-conversation-error` or `kind-conversation-error-text` is filled in.
 * The `can-retry` attribute offers Retry, which fires `retry`; `can-load-earlier` offers `loadearlier` at the top,
 * whose text an empty `kind-conversation-earlier` shows. Write a `kind-conversation-new-since`, with its words, first in
 * each row; it shows only in the row at `new-since`. Set `marks` and `positions` as properties; an empty
 * `kind-conversation-marks` draws a `kind-conversation-mark` for each.
 */
export function defineConversation(): void {
  if (customElements.get("kind-conversation")) return;
  createParts(followMinimapPrimitive, { root: "kind-follow-minimap" });
  createParts(followJumpPrimitive, {
    root: {
      tag: "kind-follow-jump",
      target: wrappedButton,
      display: "contents",
      render: (el, instance) => {
        const draw = () => {
          const button = el.querySelector(":scope > button");
          const label = followJumpText(instance.get().unread);
          if (button && button.textContent !== label) button.textContent = label;
        };
        draw();
        return instance.subscribe(draw);
      },
    },
  });
  createParts(conversationPrimitive, {
    root: {
      tag: "kind-conversation",
      kinds: { canRetry: "boolean", canLoadEarlier: "boolean", trackVisibleRange: "boolean" },
      // A `false` property otherwise reads as a missing attribute.
      defaults: { hasEarlier: true },
      // Without the attribute the callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => ({
        messages: elementMessages(el),
        ...((el as KindConversationElement).canRetry ? {} : { onRetry: undefined }),
        ...((el as KindConversationElement).canLoadEarlier ? {} : { onLoadEarlier: undefined }),
        ...((el as KindConversationElement).trackVisibleRange ? {} : { onVisibleRangeChange: undefined }),
      }),
      api: [
        "scrollToEnd",
        "prepend",
        "isFollowing",
        "getRows",
        "scrollToIndex",
        "rowElement",
        "observe",
        "position",
        "restore",
        "keepRow",
      ],
      render: (el, instance) => {
        let drawn: string | undefined;
        let markSteps: readonly number[] | undefined;
        let turnMarks: readonly number[] | undefined;
        const draw = (force?: boolean) => {
          const {
            status,
            error = "",
            markSteps: steps,
            turnMarks: turns,
            minimap,
          } = instance.get() as ConversationState;
          const earlier = el.querySelector("kind-conversation-earlier");
          const label = earlierLabel(instance.get() as ConversationState);
          if (owns(earlier) && earlier.textContent !== label) earlier.textContent = label;
          const track = el.querySelector("kind-conversation-marks");
          if (track && owns(track)) {
            if (minimap && !track.querySelector(":scope > kind-conversation-minimap"))
              track.prepend(document.createElement("kind-conversation-minimap"));
            if (force || steps !== markSteps) {
              markSteps = steps;
              drawMarks(track, steps);
            }
            if (force || turns !== turnMarks) {
              turnMarks = turns;
              drawTurns(track, turns);
            }
          }
          if (!force && `${status}\n${error}` === drawn) return;
          drawn = `${status}\n${error}`;
          fill(el.querySelector("kind-conversation-skeleton"), SKELETON_ROWS);
          const loading = el.querySelector("kind-conversation-loading");
          if (owns(loading) && !loading.textContent) loading.textContent = "Loading conversation";
          fill(el.querySelector("kind-conversation-error"), ERROR_PARTS);
          const text = el.querySelector("kind-conversation-error-text");
          if (owns(text) && text.textContent !== error) text.textContent = error;
        };
        draw();
        const unsubscribe = instance.subscribe(() => draw());
        // A state part written after the root connected; streamed rows don't count.
        const arrivals = new MutationObserver((records) => {
          const arrived = records.some((record) =>
            [...record.addedNodes].some(
              (node) =>
                node instanceof Element &&
                (STATE_PARTS.test(node.localName) || node.localName === "kind-conversation-marks"),
            ),
          );
          if (arrived) draw(true);
        });
        arrivals.observe(el, { childList: true, subtree: true });
        return () => {
          unsubscribe();
          arrivals.disconnect();
        };
      },
    },
    viewport: "kind-conversation-viewport",
    content: "kind-conversation-content",
    row: "kind-conversation-row",
    jump: { tag: "kind-conversation-jump", target: wrappedButton, display: "contents" },
    empty: "kind-conversation-empty",
    "empty-title": "kind-conversation-empty-title",
    "empty-description": "kind-conversation-empty-description",
    skeleton: "kind-conversation-skeleton",
    loading: "kind-conversation-loading",
    error: "kind-conversation-error",
    "error-icon": "kind-conversation-error-icon",
    "error-text": "kind-conversation-error-text",
    retry: { tag: "kind-conversation-retry", target: wrappedButton, display: "contents" },
    marks: "kind-conversation-marks",
    mark: "kind-conversation-mark",
    "turn-rail": "kind-conversation-turn-rail",
    minimap: "kind-conversation-minimap",
    "turn-mark": { tag: "kind-conversation-turn-mark", target: wrappedButton, display: "contents" },
    earlier: "kind-conversation-earlier",
    "new-since": "kind-conversation-new-since",
  });
}

export type KindConversationEvents = {
  rowschange: CustomEvent<{ value: ReturnType<ConversationApi["getRows"]> }>;
  visiblerangechange: CustomEvent<{ value: ConversationVisibleRange | null }>;
  retry: CustomEvent<ConversationRetryDetails & Pick<UiActionDetail, "waitUntil">>;
  loadearlier: CustomEvent<Pick<UiActionDetail, "waitUntil">>;
};

declare global {
  interface HTMLElementTagNameMap {
    "kind-follow-jump": HTMLElement & { followController?: FollowController };
    "kind-follow-minimap": HTMLElement & FollowMinimapOptions;
  }
}

export interface KindConversationElement
  extends UiElement<KindConversationEvents>,
    Pick<ConversationOptions, "messages" | "labels">,
    AttributeProperties<
      typeof conversationPrimitive,
      | "api"
      | "controller"
      | "rowKey"
      | "estimateRow"
      | "marks"
      | "positions"
      | "turnStart"
      | "minimapTurnStart"
      | "turnPreview"
      | "activity"
      | "turnMarks"
      | "focusFallback"
    > {
  api: Pick<
    ConversationApi,
    | "scrollToEnd"
    | "prepend"
    | "isFollowing"
    | "getRows"
    | "scrollToIndex"
    | "rowElement"
    | "observe"
    | "position"
    | "restore"
    | "keepRow"
  >;
  controller?: ConversationOptions["controller"];
  trackVisibleRange?: boolean;
  focusFallback?: ConversationOptions["focusFallback"];
  marks?: ConversationOptions["marks"];
  activity?: ConversationOptions["activity"];
  turnMarks?: ConversationOptions["turnMarks"];
  /** Where each `position-key`'s position is kept. A property, not an attribute. */
  positions?: ConversationOptions["positions"];
  rowKey?: ConversationOptions["rowKey"];
  estimateRow?: ConversationOptions["estimateRow"];
  turnStart?: ConversationOptions["turnStart"];
  minimapTurnStart?: ConversationOptions["minimapTurnStart"];
  turnPreview?: ConversationOptions["turnPreview"];
  /** Offers Retry while `status` is `"error"`; pressing it fires `retry`. */
  canRetry: boolean;
  /** Fires `loadearlier` as the reader nears the top; call `event.detail.waitUntil(promise)` while it loads. */
  canLoadEarlier: boolean;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-conversation": KindConversationElement;
    "kind-conversation-viewport": HTMLElement;
    "kind-conversation-content": HTMLElement;
    "kind-conversation-row": UiPartElement<typeof conversationPrimitive, "row", "value" | "index">;
    "kind-conversation-jump": HTMLElement;
    "kind-conversation-empty": HTMLElement;
    "kind-conversation-empty-title": HTMLElement;
    "kind-conversation-empty-description": HTMLElement;
    "kind-conversation-skeleton": HTMLElement;
    "kind-conversation-loading": HTMLElement;
    "kind-conversation-error": HTMLElement;
    "kind-conversation-error-icon": HTMLElement;
    "kind-conversation-error-text": HTMLElement;
    "kind-conversation-earlier": HTMLElement;
    "kind-conversation-new-since": HTMLElement;
    "kind-conversation-retry": HTMLElement;
    "kind-conversation-marks": HTMLElement;
    "kind-conversation-mark": UiPartElement<typeof conversationPrimitive, "mark", "value">;
    "kind-conversation-turn-rail": HTMLElement;
    "kind-conversation-minimap": HTMLElement;
    "kind-conversation-turn-mark": UiPartElement<
      typeof conversationPrimitive,
      "turn-mark",
      "value" | "ordinal"
    >;
  }
}
