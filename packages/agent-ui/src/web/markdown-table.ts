import {
  elementMessages,
  type MarkdownTableApi,
  type MarkdownTableOptions,
  type MarkdownTableState,
  markdownTablePrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";
import { defineInternalMenu, drawMenuItemContent, menuElement } from "./internal/menu.js";
import { defineInternalScrollArea } from "./internal/scroll-area.js";

const parts = `
  <kind-markdown-table-header>
    <kind-markdown-table-copy><button></button></kind-markdown-table-copy>
    <kind-markdown-table-formats></kind-markdown-table-formats>
  </kind-markdown-table-header>
  <kind-internal-scroll-area>
    <ui-scroll-area>
      <ui-scroll-area-viewport><ui-scroll-area-content><kind-markdown-table-table></kind-markdown-table-table></ui-scroll-area-content></ui-scroll-area-viewport>
      <ui-scroll-area-scrollbar orientation="horizontal"><ui-scroll-area-thumb></ui-scroll-area-thumb></ui-scroll-area-scrollbar>
    </ui-scroll-area>
  </kind-internal-scroll-area>`;

// Hidden from agents, which use the table's own `copy`.
const formats = `<kind-internal-menu><ui-menu><kind-markdown-table-formats-trigger><ui-menu-trigger><button type="button" data-kind-size="sm" data-agent-hidden><span data-menu-trigger-icon aria-hidden="true"></span></button></ui-menu-trigger></kind-markdown-table-formats-trigger><kind-markdown-table-formats-content><ui-menu-content side-offset="6" align="end" data-agent-hidden></ui-menu-content></kind-markdown-table-formats-content></ui-menu></kind-internal-menu>`;

// The rows each menu drew, kept across instances so a language change redraws rows the element drew, never a host's.
const drawnRows = new WeakMap<Element, MarkdownTableState["formats"]>();

/**
 * `<kind-markdown-table aria-label="Table"><table>…</table></kind-markdown-table>` moves its table into a
 * scroll area under a copy button and a menu that copies it as Markdown, CSV or HTML, unless those parts are already written. Set `--kind-markdown-table-columns`
 * to the column count so it scrolls sideways rather than squeezing its columns.
 */
export function defineMarkdownTable(): void {
  if (customElements.get("kind-markdown-table")) return;
  defineInternalScrollArea();
  defineInternalMenu();
  createParts(markdownTablePrimitive, {
    root: {
      tag: "kind-markdown-table",
      api: ["copy"],
      options: (el) => ({ messages: elementMessages(el) }),
      render: (el, instance) => {
        if (!el.querySelector("kind-markdown-table-table")) {
          const table = el.querySelector("table");
          el.innerHTML = parts;
          if (table) el.querySelector("kind-markdown-table-table")?.append(table);
        }
        const root = el.querySelector("kind-markdown-table-formats");
        if (!root) return;
        const { formatsMenu } = instance.api as MarkdownTableApi;
        if (!root.firstElementChild) root.innerHTML = formats;
        const button = root.querySelector("ui-menu-trigger > button");
        const content = root.querySelector("ui-menu-content");
        const menu = root.querySelector("ui-menu");
        const draw = () => {
          const state = instance.get() as MarkdownTableState;
          const trigger = formatsMenu.partState.trigger(state);
          if (button && button.ariaLabel !== trigger["aria-label"]) button.ariaLabel = trigger["aria-label"];
          button?.toggleAttribute("data-kind-icon-button", trigger["data-kind-icon-button"] === "");
          if (
            content &&
            drawnRows.get(content) !== state.formats &&
            (drawnRows.has(content) || !content.firstChild)
          ) {
            drawnRows.set(content, state.formats);
            content.replaceChildren(
              ...state.formats.map(({ value, label }) => {
                const item = menuElement(el.ownerDocument, "ui-menu-item", { value, label });
                drawMenuItemContent(item, { label });
                return item;
              }),
            );
          }
          if (!menu) return;
          const { controller, presentation, open } = formatsMenu.partState.menu(
            instance.get() as MarkdownTableState,
          );
          if (menu.controller !== controller) menu.controller = controller;
          if (menu.presentation !== presentation) menu.presentation = presentation;
          if (menu.open !== open) menu.open = open;
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    header: "kind-markdown-table-header",
    copy: { tag: "kind-markdown-table-copy", target: wrappedButton, display: "contents" },
    formats: "kind-markdown-table-formats",
    "formats-trigger": { tag: "kind-markdown-table-formats-trigger", display: "contents" },
    "formats-content": { tag: "kind-markdown-table-formats-content", display: "contents" },
    table: { tag: "kind-markdown-table-table", target: wrappedChild("table"), display: "contents" },
  });
}

export interface KindMarkdownTableElement
  extends UiElement<Record<never, never>>,
    AttributeProperties<typeof markdownTablePrimitive, "api" | "markdown"> {
  markdown?: MarkdownTableOptions["markdown"];
  api: Pick<MarkdownTableApi, "copy">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-markdown-table": KindMarkdownTableElement;
    "kind-markdown-table-header": HTMLElement;
    "kind-markdown-table-copy": HTMLElement;
    "kind-markdown-table-formats": HTMLElement;
    "kind-markdown-table-formats-trigger": HTMLElement;
    "kind-markdown-table-formats-content": HTMLElement;
    "kind-markdown-table-table": HTMLElement;
  }
}
