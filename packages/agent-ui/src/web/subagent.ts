import "@ui-sdk/web/avatar";
import {
  type StepApi,
  type StepOpenChangeReason,
  type SubagentPanelItem,
  type SubagentState,
  subagentMeta,
  subagentPanelDetails,
  subagentPanelPrimitive,
  subagentPreviewPrimitive,
  subagentPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, type UiActionDetail, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import { defineMarkdown, type KindMarkdownElement } from "./markdown.js";

const TRIGGER = `<kind-subagent-trigger><button><kind-subagent-icon></kind-subagent-icon><kind-subagent-avatar></kind-subagent-avatar><kind-subagent-title></kind-subagent-title><kind-subagent-meta></kind-subagent-meta></button></kind-subagent-trigger><kind-subagent-link><a>Open</a></kind-subagent-link><kind-subagent-open><button>Open</button></kind-subagent-open><kind-subagent-progress></kind-subagent-progress>`;
const END = `<kind-subagent-cancel><button><span data-kind-pending-mark="" data-status-mark="" data-status="running" aria-hidden="true"></span>Stop</button></kind-subagent-cancel><kind-subagent-result></kind-subagent-result>`;

// Parts this element filled in. A part someone wrote into keeps what they wrote, as React's children do. Kept
// across instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();

const claim = (part: Element | null): part is Element => {
  if (!part || !(owned.has(part) || !part.firstChild)) return false;
  owned.add(part);
  return true;
};

const fill = (part: Element | null, text: string) => {
  if (claim(part) && part.textContent !== text) part.textContent = text;
};

/**
 * Fills an empty avatar part with your `avatar` element, else a UI SDK Avatar of `src`, and keeps the one it wrote
 * current.
 */
const drawAvatar = (part: Element | null, src: string | undefined, element: unknown) => {
  if (!claim(part)) return;
  if (element instanceof Element) {
    if (part.firstElementChild !== element || part.childNodes.length !== 1) part.replaceChildren(element);
    return;
  }
  if (part.querySelector(":scope > :not(ui-avatar)")) part.replaceChildren();
  let image = part.querySelector("ui-avatar > img");
  if (!src) {
    image?.remove();
    return;
  }
  if (!image) {
    const avatar = part.ownerDocument.createElement("ui-avatar");
    image = avatar.appendChild(part.ownerDocument.createElement("img"));
    image.setAttribute("alt", "");
    part.replaceChildren(avatar);
  }
  if (image.getAttribute("src") !== src) image.setAttribute("src", src);
};

/**
 * `<kind-subagent agent-name="…" status="…">` takes the subagent's steps inside a `<kind-subagent-content>`, and
 * adds its trigger before that and its Stop button and result after it, unless it has a trigger of its own. It
 * writes its `result` into a `<kind-markdown>` inside an empty `kind-subagent-result`. The `can-cancel` attribute
 * shows Stop, which fires `subagentcancel`: call `event.detail.waitUntil(promise)` to keep it pending. An `href`
 * shows Open as a link; without one, the `can-open` attribute shows it as a button, which fires `subagentopen`.
 */
export function defineSubagent(): void {
  if (customElements.get("kind-subagent")) return;
  defineMarkdown();
  createParts(subagentPrimitive, {
    root: {
      tag: "kind-subagent",
      kinds: { canCancel: "boolean", canOpen: "boolean" },
      // Without the attribute the callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => ({
        ...(!(el as KindSubagentElement).canCancel && { onCancel: undefined }),
        ...(!(el as KindSubagentElement).canOpen && { onOpen: undefined }),
      }),
      events: { onCancel: "subagentcancel", onOpen: "subagentopen" },
      defaults: { agentConfirm: true },
      state: {
        open: {
          get: (api) => api.isOpen(),
          set: (api, open) => api.setOpen(!!open),
        },
      },
      api: ["isOpen", "setOpen", "expand", "collapse", "toggle"],
      render: (el, instance) => {
        // Lookups stay out of nested subagents.
        const own = (tag: string) =>
          [...el.querySelectorAll(tag)].find((part) => part.closest("kind-subagent") === el) ?? null;
        // The parts go around the content, never the other way, so a framework rendering the steps keeps every node
        // where it put it.
        if (!own("kind-subagent-trigger")) {
          let content = el.querySelector(":scope > kind-subagent-content");
          if (!content) content = el.appendChild(el.ownerDocument.createElement("kind-subagent-content"));
          content.insertAdjacentHTML("beforebegin", TRIGGER);
          content.insertAdjacentHTML("afterend", END);
        }
        const draw = () => {
          const state = instance.get() as SubagentState;
          const { title, avatarSrc, avatar, progress, result } = state;
          fill(own("kind-subagent-title"), title);
          fill(own("kind-subagent-meta"), subagentMeta(state));
          fill(own("kind-subagent-progress"), progress ?? "");
          drawAvatar(own("kind-subagent-avatar"), avatarSrc, avatar);
          const resultPart = own("kind-subagent-result");
          if (claim(resultPart)) {
            let markdown = resultPart.querySelector<KindMarkdownElement>(":scope > kind-markdown");
            // Left empty without a result, so the part hides.
            if (!result) markdown?.remove();
            else {
              if (!markdown) {
                markdown = resultPart.ownerDocument.createElement("kind-markdown");
                resultPart.replaceChildren(markdown);
              }
              if (markdown.source !== result) markdown.source = result;
            }
          }
        };
        draw();
        const unsubscribe = instance.subscribe(draw);
        const arrivals = new MutationObserver((records) => {
          // The subagent's steps and the blocks `kind-markdown` renders aren't its parts.
          const arrived = records.some(
            (record) =>
              !(
                record.target instanceof Element &&
                record.target.closest("kind-subagent-content, kind-markdown")
              ) && [...record.addedNodes].some((node) => node instanceof Element),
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
    trigger: { tag: "kind-subagent-trigger", target: wrappedButton, display: "contents" },
    avatar: "kind-subagent-avatar",
    icon: "kind-subagent-icon",
    title: "kind-subagent-title",
    meta: "kind-subagent-meta",
    link: { tag: "kind-subagent-link", target: wrappedChild("a"), display: "contents" },
    open: { tag: "kind-subagent-open", target: wrappedButton, display: "contents" },
    progress: "kind-subagent-progress",
    content: "kind-subagent-content",
    children: "kind-subagent-children",
    cancel: { tag: "kind-subagent-cancel", target: wrappedButton, display: "contents" },
    result: "kind-subagent-result",
  });
}

export type KindSubagentEvents = {
  openchange: UiChangeEvent<boolean, StepOpenChangeReason>;
  subagentcancel: CustomEvent<Pick<UiActionDetail, "waitUntil">>;
  subagentopen: CustomEvent<Pick<UiActionDetail, "waitUntil">>;
};

export interface KindSubagentElement
  extends UiElement<KindSubagentEvents>,
    AttributeProperties<typeof subagentPrimitive, "api" | "open" | "avatar"> {
  open: boolean;
  /** Your own avatar element, in place of `avatar-src`'s image. */
  avatar?: Element | undefined;
  canCancel: boolean;
  canOpen: boolean;
  api: Pick<StepApi, "isOpen" | "setOpen" | "expand" | "collapse" | "toggle">;
}

const PREVIEW_PARTS = `<kind-subagent-preview><kind-subagent-preview-trigger><button><kind-subagent-preview-mark></kind-subagent-preview-mark><span data-subagent-title></span><span data-subagent-status></span></button></kind-subagent-preview-trigger><kind-subagent-preview-content hidden><strong></strong><p data-subagent-preview-meta></p><p data-subagent-preview></p></kind-subagent-preview-content></kind-subagent-preview>`;
type Movable = Element & { moveBefore?: (node: Node, child: Node | null) => void };

type PanelDraw = {
  rows: Map<string, ReturnType<typeof panelRow>>;
  anchor?: { id: string; align: "center" | "end" };
};

const panelDraws = new WeakMap<Element, PanelDraw>();

function panelPart(parent: Element, type: "viewport" | "list" | "empty", text = "") {
  const tag = `kind-subagent-panel-${type}`;
  const existing = parent.querySelector(`:scope > ${tag}`);
  if (existing) return existing;
  const part = parent.ownerDocument.createElement(tag);
  part.textContent = text;
  return parent.appendChild(part);
}

function panelRow(doc: Document, id: string) {
  const el = doc.createElement("kind-subagent-panel-row");
  el.setAttribute("value", id);
  el.innerHTML = PREVIEW_PARTS;
  const preview = el.firstElementChild as HTMLElement & { item?: SubagentPanelItem };
  const title = el.querySelector("[data-subagent-title]") as Element;
  const status = el.querySelector("[data-subagent-status]") as Element;
  const lines = Array.from(el.querySelectorAll("kind-subagent-preview-content > *"));
  return {
    el,
    update(item: SubagentPanelItem) {
      if (preview.item !== item) preview.item = item;
      const detail = subagentPanelDetails(item);
      const write = (part: Element, text: string) => {
        if (part.textContent !== text) part.textContent = text;
      };
      write(title, item.title);
      write(status, detail.status);
      const words = [item.title, detail.metadata, detail.summary];
      for (const [index, line] of lines.entries()) write(line, words[index] ?? "");
    },
  };
}

/** Registers the data-driven `<kind-subagent-panel>`; set `items` as a property. */
export function defineSubagentPanel(): void {
  if (customElements.get("kind-subagent-panel")) return;
  createParts(subagentPreviewPrimitive, {
    root: "kind-subagent-preview",
    trigger: { tag: "kind-subagent-preview-trigger", target: wrappedButton, display: "contents" },
    content: "kind-subagent-preview-content",
    mark: "kind-subagent-preview-mark",
  });
  createParts(subagentPanelPrimitive, {
    root: {
      tag: "kind-subagent-panel",
      render: (el, instance) => {
        const viewport = panelPart(el, "viewport");
        const list: Movable = panelPart(viewport, "list");
        panelPart(viewport, "empty", "No subagents yet");
        const saved: PanelDraw = panelDraws.get(list) ?? { rows: new Map() };
        panelDraws.set(list, saved);
        const { rows } = saved;
        const draw = () => {
          const { items: history, visible: items } = instance.get();
          const visible = new Set(items.map(({ id }) => id));
          const last = items.at(-1);
          const center = items[Math.floor(items.length / 2)];
          delete saved.anchor;
          if (last && center && items[0] !== history[0]) {
            saved.anchor =
              last === history.at(-1) ? { id: last.id, align: "end" } : { id: center.id, align: "center" };
          }
          for (const [key, row] of rows) {
            if (visible.has(key)) continue;
            row.el.remove();
            rows.delete(key);
          }
          let before = list.firstElementChild;
          for (const item of items) {
            let row = rows.get(item.id);
            if (!row) {
              row = panelRow(el.ownerDocument, item.id);
              rows.set(item.id, row);
            }
            row.update(item);
            if (row.el !== before) {
              if (row.el.isConnected && list.moveBefore) list.moveBefore(row.el, before);
              else list.insertBefore(row.el, before);
            }
            before = row.el.nextElementSibling;
          }
        };
        // Let the viewport bind before drawing the virtualizer's initial window.
        let ready = false;
        const unsubscribe = instance.subscribe(() => {
          if (ready) draw();
        });
        queueMicrotask(() => {
          if (!el.isConnected) return;
          const anchor = saved.anchor;
          if (anchor && !instance.get().visible.some(({ id }) => id === anchor.id)) {
            instance.api.reveal(anchor.id, anchor.align);
          }
          ready = true;
          draw();
        });
        return unsubscribe;
      },
    },
    viewport: "kind-subagent-panel-viewport",
    list: "kind-subagent-panel-list",
    row: "kind-subagent-panel-row",
    empty: "kind-subagent-panel-empty",
  });
}

export interface KindSubagentPanelElement
  extends HTMLElement,
    AttributeProperties<typeof subagentPanelPrimitive> {
  items: readonly SubagentPanelItem[] | undefined;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-subagent": KindSubagentElement;
    "kind-subagent-trigger": HTMLElement;
    "kind-subagent-avatar": HTMLElement;
    "kind-subagent-icon": HTMLElement;
    "kind-subagent-title": HTMLElement;
    "kind-subagent-meta": HTMLElement;
    "kind-subagent-link": HTMLElement;
    "kind-subagent-open": HTMLElement;
    "kind-subagent-progress": HTMLElement;
    "kind-subagent-content": HTMLElement;
    "kind-subagent-children": HTMLElement;
    "kind-subagent-cancel": HTMLElement;
    "kind-subagent-result": HTMLElement;
    "kind-subagent-panel": KindSubagentPanelElement;
  }
}
