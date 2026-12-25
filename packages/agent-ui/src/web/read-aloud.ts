import {
  type ReadAloudApi,
  type ReadAloudOptions,
  type ReadAloudRateChangeReason,
  type ReadAloudState,
  readAloudPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";

const DEFAULT_PARTS = `
  <kind-read-aloud-toggle><button></button></kind-read-aloud-toggle>
  <kind-read-aloud-bar hidden>
    <kind-read-aloud-pause><button></button></kind-read-aloud-pause>
    <kind-read-aloud-speed><button></button></kind-read-aloud-speed>
  </kind-read-aloud-bar>`;

// Parts this element filled in, and so writes. A part someone wrote keeps its own, as React's children do. Kept across
// instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();

const text = (part: Element | null, value: string) => {
  if (!part || !(owned.has(part) || !part.textContent?.trim())) return;
  owned.add(part);
  if (part.textContent !== value) part.textContent = value;
};

/**
 * `<kind-read-aloud text="…">` fills in its button and bar when it has no children. Set `speech` as a property, like
 * `createSpeechSynthesis()`. A new speed fires `ratechange`.
 */
export function defineReadAloud(): void {
  if (customElements.get("kind-read-aloud")) return;
  createParts(readAloudPrimitive, {
    root: {
      tag: "kind-read-aloud",
      state: {
        rate: {
          get: (api) => api.getRate(),
          set: (api, rate) => api.changeRate(Number(rate)),
        },
      },
      // `read`, `stop`, `pause`, `resume` and `setRate` are offered only while available, so they aren't copied.
      api: ["getRate", "changeRate", "toggle", "togglePause"],
      render: (el, instance) => {
        if (!el.firstElementChild) el.innerHTML = DEFAULT_PARTS;
        const draw = () => {
          const state = instance.get() as ReadAloudState;
          text(
            el.querySelector("kind-read-aloud-toggle > button"),
            state.phase === "idle" ? state.label : "Stop reading",
          );
          text(
            el.querySelector("kind-read-aloud-pause > button"),
            state.phase === "paused" ? "Resume" : "Pause",
          );
          text(el.querySelector("kind-read-aloud-speed > button"), `${state.rate}×`);
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    toggle: { tag: "kind-read-aloud-toggle", target: wrappedButton, display: "contents" },
    bar: "kind-read-aloud-bar",
    pause: { tag: "kind-read-aloud-pause", target: wrappedButton, display: "contents" },
    speed: { tag: "kind-read-aloud-speed", target: wrappedButton, display: "contents" },
  });
}

export type KindReadAloudEvents = {
  ratechange: UiChangeEvent<number, ReadAloudRateChangeReason>;
};

export interface KindReadAloudElement
  extends UiElement<KindReadAloudEvents>,
    AttributeProperties<typeof readAloudPrimitive, "api" | "rate" | "speech"> {
  rate: number;
  speech?: ReadAloudOptions["speech"];
  api: Pick<ReadAloudApi, "getRate" | "changeRate" | "toggle" | "togglePause">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-read-aloud": KindReadAloudElement;
    "kind-read-aloud-toggle": HTMLElement;
    "kind-read-aloud-bar": HTMLElement;
    "kind-read-aloud-pause": HTMLElement;
    "kind-read-aloud-speed": HTMLElement;
  }
}
