import { indicatorLabel, thinkingIndicatorPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";

const parts = `<kind-thinking-indicator-dots><kind-thinking-indicator-dot></kind-thinking-indicator-dot><kind-thinking-indicator-dot></kind-thinking-indicator-dot><kind-thinking-indicator-dot></kind-thinking-indicator-dot></kind-thinking-indicator-dots><kind-thinking-indicator-label></kind-thinking-indicator-label>`;

// Labels this element filled in. A label someone wrote into keeps it, as React's `ThinkingIndicatorLabel` children do.
const owned = new WeakSet<Element>();

/**
 * `<kind-thinking-indicator label="…">` fills in its label and dots when it has no children, and writes its words into
 * an empty `<kind-thinking-indicator-label>`. Write your own children, an icon among them, to replace the dots.
 */
export function defineThinkingIndicator(): void {
  if (customElements.get("kind-thinking-indicator")) return;
  createParts(thinkingIndicatorPrimitive, {
    root: {
      tag: "kind-thinking-indicator",
      render: (el, instance) => {
        if (!el.firstElementChild) el.innerHTML = parts;
        const label = el.querySelector("kind-thinking-indicator-label");
        const draw = () => {
          const text = indicatorLabel(instance.get());
          if (!label || !(owned.has(label) || !label.firstChild)) return;
          owned.add(label);
          if (label.textContent !== text) label.textContent = text;
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    label: "kind-thinking-indicator-label",
    dots: "kind-thinking-indicator-dots",
    dot: "kind-thinking-indicator-dot",
  });
}

export interface KindThinkingIndicatorElement
  extends UiElement<Record<never, never>>,
    AttributeProperties<typeof thinkingIndicatorPrimitive> {}

declare global {
  interface HTMLElementTagNameMap {
    "kind-thinking-indicator": KindThinkingIndicatorElement;
    "kind-thinking-indicator-label": HTMLElement;
    "kind-thinking-indicator-dots": HTMLElement;
    "kind-thinking-indicator-dot": HTMLElement;
  }
}
