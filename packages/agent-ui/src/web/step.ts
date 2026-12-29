import {
  type StepApi,
  type StepOpenChangeReason,
  stepListPrimitive,
  stepPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement, UiPartElement } from "@ui-sdk/web/events";

const mounted = new WeakSet<Element>();

export function defineStep(): void {
  if (customElements.get("kind-step")) return;
  createParts(stepPrimitive, {
    root: {
      tag: "kind-step",
      options: (el) => (mounted.has(el) ? { lazy: false } : {}),
      state: {
        open: {
          get: (api) => api.isOpen(),
          set: (api, open) => api.setOpen(!!open),
        },
      },
      api: ["isOpen", "setOpen", "expand", "collapse", "toggle"],
      render: (el, instance) => {
        if (instance.get().contentMounted === undefined && !mounted.has(el)) return;
        const mount = () => {
          if (instance.get().contentMounted === false) return;
          mounted.add(el);
          for (const template of el.querySelectorAll<HTMLTemplateElement>("kind-step-content > template")) {
            if (template.closest("kind-step") === el) template.replaceWith(template.content);
          }
        };
        mount();
        const unsubscribe = instance.subscribe(mount);
        const arrivals = new MutationObserver(mount);
        arrivals.observe(el, { childList: true, subtree: true });
        return () => {
          unsubscribe();
          arrivals.disconnect();
        };
      },
    },
    trigger: { tag: "kind-step-trigger", target: wrappedButton, display: "contents" },
    row: "kind-step-row",
    icon: "kind-step-icon",
    title: "kind-step-title",
    meta: "kind-step-meta",
    content: "kind-step-content",
    children: "kind-step-children",
  });
}

/** Wrap each `<kind-step-trigger>` in a `<kind-step-list-item value="…">` to join the list's single Tab stop. */
export function defineStepList(): void {
  if (customElements.get("kind-step-list")) return;
  createParts(stepListPrimitive, {
    root: "kind-step-list",
    item: { tag: "kind-step-list-item", target: (el) => el.querySelector("button"), display: "contents" },
  });
}

export type KindStepEvents = { openchange: UiChangeEvent<boolean, StepOpenChangeReason> };

export interface KindStepElement
  extends UiElement<KindStepEvents>,
    AttributeProperties<typeof stepPrimitive, "api" | "open"> {
  open: boolean;
  api: Pick<StepApi, "isOpen" | "setOpen" | "expand" | "collapse" | "toggle">;
}

export interface KindStepListElement
  extends UiElement<Record<never, never>>,
    AttributeProperties<typeof stepListPrimitive> {}

declare global {
  interface HTMLElementTagNameMap {
    "kind-step": KindStepElement;
    "kind-step-trigger": HTMLElement;
    "kind-step-row": HTMLElement;
    "kind-step-icon": HTMLElement;
    "kind-step-title": HTMLElement;
    "kind-step-meta": HTMLElement;
    "kind-step-content": HTMLElement;
    "kind-step-children": HTMLElement;
    "kind-step-list": KindStepListElement;
    "kind-step-list-item": UiPartElement<typeof stepListPrimitive, "item", "value">;
  }
}
