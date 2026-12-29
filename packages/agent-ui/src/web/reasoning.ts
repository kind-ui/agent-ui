import {
  type ReasoningOptions,
  reasoningPrimitive,
  type StepApi,
  type StepOpenChangeReason,
} from "@kind-ui/agent-ui/core";
import { createParts, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import { defineMarkdown, type KindMarkdownElement, type MarkdownComponents } from "./markdown.js";

const DEFAULT_PARTS = `<kind-reasoning-trigger><button><kind-reasoning-icon></kind-reasoning-icon><kind-reasoning-title></kind-reasoning-title></button></kind-reasoning-trigger><kind-reasoning-content></kind-reasoning-content>`;

// Titles this element filled in. A title someone wrote text into keeps it, as React's `ReasoningTitle` children do.
// Kept across instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();
// Elements whose content mounted once, so a `lazy` element put back keeps it.
const mounted = new WeakSet<Element>();
// Elements this element filled in, which get their Markdown when the content first mounts.
const filled = new WeakSet<Element>();

/**
 * `<kind-reasoning status="…" text="…">` fills in its trigger and content when it has no children. It writes its
 * title into an empty `<kind-reasoning-title>`, and its `text` into a `<kind-markdown>` inside its content. Set
 * `extensions` before it connects.
 */
export function defineReasoning(): void {
  if (customElements.get("kind-reasoning")) return;
  defineMarkdown();
  createParts(reasoningPrimitive, {
    root: {
      tag: "kind-reasoning",
      state: {
        open: {
          get: (api) => api.isOpen(),
          set: (api, open) => api.setOpen(!!open),
        },
      },
      api: ["isOpen", "setOpen", "expand", "collapse", "toggle"],
      options: (el) => (mounted.has(el) ? { lazy: false } : {}),
      render: (el, instance) => {
        if (!el.firstElementChild) {
          el.innerHTML = DEFAULT_PARTS;
          filled.add(el);
        }
        // A Markdown the host wrote keeps its own `components` until this element is given some.
        let given: unknown;
        const draw = () => {
          const { title, text, status, components, contentMounted, extensions } = instance.get();
          if (contentMounted !== false) {
            mounted.add(el);
            const content = el.querySelector(":scope > kind-reasoning-content");
            if (filled.has(el) && content && !content.querySelector(":scope > kind-markdown")) {
              // Markdown reads `extensions` as it connects, so they're set before it goes in.
              const markdown = document.createElement("kind-markdown");
              if (extensions) markdown.extensions = extensions;
              content.append(markdown);
            }
          }
          const titlePart = el.querySelector("kind-reasoning-title");
          if (titlePart && (owned.has(titlePart) || !titlePart.textContent)) {
            owned.add(titlePart);
            if (titlePart.textContent !== title) titlePart.textContent = title;
          }
          const markdown = el.querySelector<KindMarkdownElement>(
            ":scope > kind-reasoning-content > kind-markdown",
          );
          if (markdown) {
            if (components ? markdown.components !== components : given)
              markdown.components = components as MarkdownComponents;
            given = components;
            if (markdown.source !== text) markdown.source = text;
            const streaming = status === "running";
            if (markdown.streaming !== streaming) markdown.streaming = streaming;
          }
        };
        draw();
        const unsubscribe = instance.subscribe(draw);
        const arrivals = new MutationObserver((records) => {
          // The blocks `kind-markdown` renders for each chunk aren't parts.
          const arrived = records.some(
            (record) =>
              !(record.target instanceof Element && record.target.closest("kind-markdown")) &&
              [...record.addedNodes].some((node) => node instanceof Element),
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
    trigger: { tag: "kind-reasoning-trigger", target: wrappedButton, display: "contents" },
    icon: "kind-reasoning-icon",
    title: "kind-reasoning-title",
    content: "kind-reasoning-content",
  });
}

export type KindReasoningEvents = { openchange: UiChangeEvent<boolean, StepOpenChangeReason> };

export interface KindReasoningElement
  extends UiElement<KindReasoningEvents>,
    AttributeProperties<typeof reasoningPrimitive, "api" | "open" | "extensions" | "components"> {
  open: boolean;
  extensions?: ReasoningOptions["extensions"];
  components?: MarkdownComponents;
  api: Pick<StepApi, "isOpen" | "setOpen" | "expand" | "collapse" | "toggle">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-reasoning": KindReasoningElement;
    "kind-reasoning-trigger": HTMLElement;
    "kind-reasoning-icon": HTMLElement;
    "kind-reasoning-title": HTMLElement;
    "kind-reasoning-content": HTMLElement;
  }
}
