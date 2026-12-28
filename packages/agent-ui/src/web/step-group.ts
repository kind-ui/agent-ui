import {
  codeSpans,
  type StepApi,
  type StepGroupApi,
  type StepGroupHeaderOptions,
  type StepGroupHeaderState,
  type StepGroupOptions,
  type StepGroupState,
  type StepOpenChangeReason,
  stepGroupHeaderPrimitive,
  stepGroupPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";

const TRIGGER = `<kind-step-group-trigger><button><kind-step-group-icon></kind-step-group-icon><kind-step-group-title></kind-step-group-title><kind-step-group-meta></kind-step-group-meta></button></kind-step-group-trigger>`;
const HEADER_TRIGGER = TRIGGER.replaceAll("kind-step-group-", "kind-step-group-header-");
const generatedHeaders = new WeakSet<Element>();

// Parts this element filled in. A part someone wrote into keeps what they wrote, as React's children do. Kept
// across instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();
const filled = new WeakMap<Element, string>();

// Writes text with its backticks as `code` elements.
const fill = (part: Element | null, text: string, parseCode = true) => {
  // Pretty-printed markup leaves whitespace in a part nobody wrote into.
  if (!part || !(owned.has(part) || (!part.firstElementChild && !part.textContent?.trim()))) return;
  owned.add(part);
  if (filled.get(part) === text) return;
  filled.set(part, text);
  if (!parseCode) {
    part.textContent = text;
    return;
  }
  part.replaceChildren(
    ...codeSpans(text).map((piece, index) => {
      if (!(index % 2)) return piece;
      const code = part.ownerDocument.createElement("code");
      code.textContent = piece;
      return code;
    }),
  );
};

/**
 * `<kind-step-group>` takes its content, the steps or anything else, inside a `<kind-step-group-content>` (in a
 * `<kind-step-group-children>`), and adds its trigger before that unless it has one of its own. `items` and `kinds`
 * are properties.
 */
export function defineStepGroup(): void {
  if (customElements.get("kind-step-group")) return;
  createParts(stepGroupPrimitive, {
    root: {
      tag: "kind-step-group",
      state: {
        open: {
          get: (api) => api.isOpen(),
          set: (api, open) => api.setOpen(!!open),
        },
      },
      api: ["isOpen", "setOpen", "expand", "collapse", "toggle", "getRows"],
      render: (el, instance) => {
        // Lookups stay out of nested groups.
        const own = (tag: string) =>
          [...el.querySelectorAll(tag)].find((part) => part.closest("kind-step-group") === el) ?? null;
        // The trigger goes before the content, never the other way, so a framework rendering the steps keeps every
        // node where it put it.
        if (!own("kind-step-group-trigger")) {
          let content = el.querySelector(":scope > kind-step-group-content");
          if (!content) content = el.appendChild(el.ownerDocument.createElement("kind-step-group-content"));
          content.insertAdjacentHTML("beforebegin", TRIGGER);
        }

        const draw = () => {
          const { title, meta } = instance.get() as StepGroupState;
          fill(own("kind-step-group-title"), title);
          fill(own("kind-step-group-meta"), meta);
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    trigger: { tag: "kind-step-group-trigger", target: wrappedButton, display: "contents" },
    icon: "kind-step-group-icon",
    title: "kind-step-group-title",
    meta: "kind-step-group-meta",
    content: "kind-step-group-content",
    children: "kind-step-group-children",
    viewport: "kind-step-group-viewport",
    rows: "kind-step-group-rows",
    row: "kind-step-group-row",
  });
}

/** Registers the standalone header for work rows rendered elsewhere by the host. */
export function defineStepGroupHeader(): void {
  if (customElements.get("kind-step-group-header")) return;
  createParts(stepGroupHeaderPrimitive, {
    root: {
      tag: "kind-step-group-header",
      state: {
        open: {
          get: (api) => api.isOpen(),
          set: (api, open) => api.setOpen(!!open),
        },
      },
      api: ["isOpen", "setOpen", "expand", "collapse", "toggle"],
      render: (el, instance) => {
        const selector = ":scope > kind-step-group-header-trigger";
        const draw = () => {
          const triggers = [...el.querySelectorAll(selector)];
          const generated = triggers.find((trigger) => generatedHeaders.has(trigger));
          const authored = triggers.find((trigger) => !generatedHeaders.has(trigger));
          if (authored) {
            generated?.remove();
          } else if (!generated) {
            el.insertAdjacentHTML("afterbegin", HEADER_TRIGGER);
            const fallback = el.firstElementChild;
            if (fallback) generatedHeaders.add(fallback);
          }
          const { title, meta } = instance.get() as StepGroupHeaderState;
          fill(el.querySelector("kind-step-group-header-title"), title);
          fill(el.querySelector("kind-step-group-header-meta"), meta, false);
        };
        draw();
        const unsubscribe = instance.subscribe(draw);
        const children = new MutationObserver(draw);
        children.observe(el, { childList: true });
        return () => {
          children.disconnect();
          unsubscribe();
        };
      },
    },
    trigger: { tag: "kind-step-group-header-trigger", target: wrappedButton, display: "contents" },
    icon: "kind-step-group-header-icon",
    title: "kind-step-group-header-title",
    meta: "kind-step-group-header-meta",
  });
}

export type KindStepGroupEvents = {
  openchange: UiChangeEvent<boolean, StepOpenChangeReason>;
  rowschange: CustomEvent<{ value: ReturnType<StepGroupApi["getRows"]> }>;
};

export interface KindStepGroupElement
  extends UiElement<KindStepGroupEvents>,
    AttributeProperties<typeof stepGroupPrimitive, "api" | "open"> {
  open: boolean;
  items?: StepGroupOptions["items"];
  kinds?: StepGroupOptions["kinds"];
  api: Pick<StepApi, "isOpen" | "setOpen" | "expand" | "collapse" | "toggle"> & Pick<StepGroupApi, "getRows">;
}

export interface KindStepGroupHeaderElement
  extends UiElement<Pick<KindStepGroupEvents, "openchange">>,
    AttributeProperties<typeof stepGroupHeaderPrimitive, "api" | "open"> {
  open: boolean;
  items?: StepGroupHeaderOptions["items"];
  kinds?: StepGroupHeaderOptions["kinds"];
  api: Pick<StepApi, "isOpen" | "setOpen" | "expand" | "collapse" | "toggle">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-step-group": KindStepGroupElement;
    "kind-step-group-trigger": HTMLElement;
    "kind-step-group-icon": HTMLElement;
    "kind-step-group-title": HTMLElement;
    "kind-step-group-meta": HTMLElement;
    "kind-step-group-content": HTMLElement;
    "kind-step-group-children": HTMLElement;
    "kind-step-group-viewport": HTMLElement;
    "kind-step-group-rows": HTMLElement;
    "kind-step-group-row": HTMLElement;
    "kind-step-group-header": KindStepGroupHeaderElement;
    "kind-step-group-header-trigger": HTMLElement;
    "kind-step-group-header-icon": HTMLElement;
    "kind-step-group-header-title": HTMLElement;
    "kind-step-group-header-meta": HTMLElement;
  }
}
