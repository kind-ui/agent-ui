import {
  elementMessages,
  type ShortcutOption,
  type ShortcutsSheetGroup,
  type ShortcutsSheetOptions,
  type ShortcutsSheetState,
  shortcutsSheetPrimitive,
} from "@kind-ui/agent-ui/core";
import type { DialogOpenChangeReason } from "@ui-sdk/core/dialog";
import { createParts, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";

const DEFAULT_PARTS = `
  <kind-shortcuts-sheet-trigger><button></button></kind-shortcuts-sheet-trigger>
  <kind-shortcuts-sheet-backdrop hidden></kind-shortcuts-sheet-backdrop>
  <kind-shortcuts-sheet-content hidden>
    <kind-shortcuts-sheet-title><h2></h2></kind-shortcuts-sheet-title>
    <kind-shortcuts-sheet-list></kind-shortcuts-sheet-list>
    <kind-shortcuts-sheet-empty><p></p></kind-shortcuts-sheet-empty>
    <kind-shortcuts-sheet-close><button></button></kind-shortcuts-sheet-close>
  </kind-shortcuts-sheet-content>`;

// Parts this element filled in, and so writes. A part someone wrote keeps its own, as React's children do. Kept across
// instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();
// The groups each list was last drawn from, so a redraw that lists the same shortcuts writes nothing.
const drawn = new WeakMap<Element, ShortcutsSheetGroup[]>();
const instances = new WeakMap<Element, { get: () => unknown }>();
const viewports = new WeakMap<Element, Element>();

const owns = (part: Element | null): part is Element => {
  if (!part || !(owned.has(part) || (!part.firstElementChild && !part.textContent?.trim()))) return false;
  owned.add(part);
  return true;
};

const text = (part: Element | null, value: string) => {
  if (owns(part) && part.textContent !== value) part.textContent = value;
};

const element = (document: Document, tag: string, mark: string, value?: string) => {
  const node = document.createElement(tag);
  node.setAttribute(mark, "");
  if (value !== undefined) node.textContent = value;
  return node;
};

// The same markup React's `ShortcutsSheetList` renders.
const drawGroups = (list: Element, groups: ShortcutsSheetGroup[]) => {
  if (drawn.get(list) === groups) return;
  drawn.set(list, groups);
  const document = list.ownerDocument;
  list.replaceChildren(
    ...groups.map((group) => {
      const section = element(document, "div", "data-shortcuts-sheet-group");
      const entries = element(document, "ul", "data-shortcuts-sheet-entries");
      for (const entry of group.entries) {
        const row = element(document, "li", "data-shortcuts-sheet-entry");
        const keys = element(document, "kbd", "data-kind-kbd", entry.hint);
        keys.setAttribute("translate", "no");
        const description = document.createElement("span");
        description.textContent = entry.description;
        row.append(description, keys);
        entries.append(row);
      }
      section.append(element(document, "h3", "data-shortcuts-sheet-group-label", group.label), entries);
      return section;
    }),
  );
};

/**
 * `<kind-shortcuts-sheet>` fills in its trigger and dialog when it has no children, and lists the page's shortcuts
 * each time it opens. Set `items` and `groupLabels` as properties. Opening or closing fires `openchange`.
 */
export function defineShortcutsSheet(): void {
  if (customElements.get("kind-shortcuts-sheet")) return;
  createParts(shortcutsSheetPrimitive, {
    root: {
      tag: "kind-shortcuts-sheet",
      defaults: { registered: true },
      options: (el) => ({ messages: elementMessages(el) }),
      state: {
        open: {
          get: (api) => api.isOpen(),
          set: (api, open) => api.setOpen(!!open),
        },
      },
      // `open` and `close` are offered only while available, so they aren't copied onto `api`.
      api: ["isOpen", "setOpen", "refresh"],
      // A sheet sits in a full-screen viewport, which the content moves into while it presents as one.
      portal: {
        slots: ["content"],
        container: (el) => {
          if ((instances.get(el)?.get() as ShortcutsSheetState | undefined)?.presentation !== "sheet")
            return null;
          let viewport = viewports.get(el);
          if (!viewport) {
            const created = el.ownerDocument.createElement("kind-shortcuts-sheet-viewport");
            // It leaves once the content has moved back in place.
            new MutationObserver(() => created.hasChildNodes() || created.remove()).observe(created, {
              childList: true,
            });
            viewports.set(el, created);
            viewport = created;
          }
          if (viewport.parentNode !== el) el.append(viewport);
          return viewport;
        },
      },
      render: (el, instance) => {
        instances.set(el, instance);
        if (!el.firstElementChild) el.innerHTML = DEFAULT_PARTS;
        const draw = () => {
          const state = instance.get() as ShortcutsSheetState;
          text(el.querySelector("kind-shortcuts-sheet-trigger > button"), state.label);
          text(el.querySelector("kind-shortcuts-sheet-title > h2"), state.label);
          text(el.querySelector("kind-shortcuts-sheet-empty > p"), state.emptyText);
          text(el.querySelector("kind-shortcuts-sheet-close > button"), state.t("done"));
          const list = el.querySelector("kind-shortcuts-sheet-list");
          if (list && owns(list)) drawGroups(list, state.groups);
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    trigger: { tag: "kind-shortcuts-sheet-trigger", target: wrappedButton, display: "contents" },
    backdrop: "kind-shortcuts-sheet-backdrop",
    viewport: "kind-shortcuts-sheet-viewport",
    content: "kind-shortcuts-sheet-content",
    title: { tag: "kind-shortcuts-sheet-title", target: wrappedChild("h2"), display: "contents" },
    list: "kind-shortcuts-sheet-list",
    empty: { tag: "kind-shortcuts-sheet-empty", target: wrappedChild("p"), display: "contents" },
    close: { tag: "kind-shortcuts-sheet-close", target: wrappedButton, display: "contents" },
  });
}

export type KindShortcutsSheetEvents = {
  openchange: UiChangeEvent<boolean, DialogOpenChangeReason | "shortcut">;
};

export interface KindShortcutsSheetElement
  extends UiElement<KindShortcutsSheetEvents>,
    AttributeProperties<
      typeof shortcutsSheetPrimitive,
      "api" | "open" | "items" | "groupLabels" | "shortcut" | "messages" | "labels"
    >,
    Pick<ShortcutsSheetOptions, "messages" | "labels"> {
  open: boolean;
  items?: ShortcutsSheetOptions["items"];
  /** Keys that open it, `false` for none, or a `ShortcutBinding` your app's keymap runs. As an attribute, keys only. */
  shortcut?: ShortcutOption | undefined;
  groupLabels?: ShortcutsSheetOptions["groupLabels"];
  api: { isOpen: () => boolean; setOpen: (open: boolean) => boolean; refresh: () => void };
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-shortcuts-sheet": KindShortcutsSheetElement;
    "kind-shortcuts-sheet-trigger": HTMLElement;
    "kind-shortcuts-sheet-backdrop": HTMLElement;
    "kind-shortcuts-sheet-viewport": HTMLElement;
    "kind-shortcuts-sheet-content": HTMLElement;
    "kind-shortcuts-sheet-title": HTMLElement;
    "kind-shortcuts-sheet-list": HTMLElement;
    "kind-shortcuts-sheet-empty": HTMLElement;
    "kind-shortcuts-sheet-close": HTMLElement;
  }
}
