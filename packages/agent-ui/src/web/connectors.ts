import {
  type ConnectorsApi,
  type ConnectorsChangeReason,
  type ConnectorsContentState,
  type ConnectorsOptions,
  type ConnectorsRow,
  type ConnectorsState,
  type ConnectorsToolsChange,
  connectorsPrimitive,
} from "@kind-ui/agent-ui/core";
import type { MenuOpenChangeReason } from "@ui-sdk/core/menu";
import { createParts } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import {
  defineInternalMenu,
  drawMenuItemContent,
  menuElement as element,
  placeMenuChild as place,
} from "./internal/menu.js";

const DEFAULT_PARTS = `<kind-internal-menu><ui-menu><kind-connectors-trigger><ui-menu-trigger><button type="button" data-agent-hidden><span data-menu-trigger-icon aria-hidden="true"></span><span data-connectors-count></span></button></ui-menu-trigger></kind-connectors-trigger><kind-connectors-content><ui-menu-content side-offset="6" align="start"></ui-menu-content></kind-connectors-content></ui-menu></kind-internal-menu>`;

const STATUS_MARKS = { connecting: "running", "needs-auth": "warning", error: "error" } as const;

// Contents this element filled in, and so draws the rows of. A content someone wrote keeps its rows, as React's
// children do. Kept across instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();
const drawn = new WeakMap<Element, ConnectorsContentState>();

type Checkable = HTMLElement & { checked: boolean };

const drawSwitch = (
  document: Document,
  el: Element | undefined,
  item: {
    value: string;
    label: string;
    description?: string | undefined;
    checked: boolean;
    disabled: boolean;
  },
) => {
  const box = (el ?? element(document, "ui-menu-checkbox-item")) as Checkable;
  box.setAttribute("value", item.value);
  box.setAttribute("label", item.label);
  box.toggleAttribute("disabled", item.disabled);
  let indicator = box.querySelector(":scope > [data-menu-switch]");
  if (!indicator) {
    indicator = element(document, "ui-menu-item-indicator", {
      "keep-mounted": "",
      "data-menu-switch": "",
      "aria-hidden": "true",
    });
    indicator.append(element(document, "span", { "data-menu-switch-thumb": "" }));
  }
  drawMenuItemContent(box, item, [indicator]);
  if (box.checked !== item.checked) box.checked = item.checked;
  return box;
};

/** "All tools", a separator, then a switch per tool, reused by value so a focused switch keeps focus. */
const drawTools = (document: Document, content: Element, row: ConnectorsRow, canToggle: boolean) => {
  const existing = new Map(
    [...content.querySelectorAll(":scope > ui-menu-checkbox-item")].map((el) => [
      el.getAttribute("value"),
      el,
    ]),
  );
  const switches = [
    { value: row.value, label: "All tools", checked: row.allEnabled, disabled: !canToggle },
    ...row.tools.map((tool) => ({
      value: tool.value,
      label: tool.name,
      description: tool.description,
      checked: tool.enabled,
      disabled: !canToggle,
    })),
  ];
  let previous: Element | null = null;
  for (const [index, item] of switches.entries()) {
    const el = drawSwitch(document, existing.get(item.value), item);
    existing.delete(item.value);
    place(content, el, previous ? previous.nextElementSibling : content.firstElementChild);
    previous = el;
    if (index === 0) {
      const separator =
        content.querySelector(":scope > ui-menu-separator") ?? element(document, "ui-menu-separator");
      place(content, separator, previous.nextElementSibling);
      previous = separator;
    }
  }
  for (const el of existing.values()) el.remove();
};

const drawRow = (document: Document, el: Element | undefined, row: ConnectorsRow, canToggle: boolean) => {
  if (!row.submenu) {
    const item = el ?? element(document, "ui-menu-item", { "data-row": row.id });
    item.setAttribute("value", row.value);
    item.setAttribute("label", row.name);
    item.toggleAttribute("disabled", row.disabled);
    let mark = item.querySelector(":scope > [data-connectors-status]");
    if (row.status === "connected") mark?.remove();
    else {
      mark ??= element(document, "span", {
        "data-connectors-status": "",
        "data-status-mark": "",
        "aria-hidden": "true",
      });
      mark.setAttribute("data-status", STATUS_MARKS[row.status]);
    }
    drawMenuItemContent(
      item,
      { label: row.name, description: row.error, icon: row.icon, meta: row.meta },
      row.status === "connected" || !mark ? [] : [mark],
    );
    return item;
  }
  let sub = el;
  if (!sub) {
    sub = element(document, "ui-menu-sub", { "data-row": row.id });
    sub.append(element(document, "ui-menu-sub-trigger"), element(document, "ui-menu-sub-content"));
  }
  const trigger = sub.querySelector(":scope > ui-menu-sub-trigger");
  const content = sub.querySelector(":scope > ui-menu-sub-content");
  if (trigger) {
    const chevron =
      trigger.querySelector(":scope > [data-menu-chevron]") ??
      element(document, "span", { "data-menu-chevron": "" });
    drawMenuItemContent(
      trigger,
      { label: row.name, icon: row.icon, meta: row.meta, metaLabel: row.metaLabel },
      [chevron],
    );
  }
  if (content) drawTools(document, content, row, canToggle);
  return sub;
};

/**
 * Draws the rows into `parent`, reusing each row's element by its connector's `id`, and replacing it only when it
 * turns between a submenu and a plain item, so focus and highlight survive a change while the menu is open.
 */
const drawRows = (parent: Element, { rows, canToggle }: ConnectorsContentState) => {
  const document = parent.ownerDocument;
  const existing = new Map<string, Element>();
  for (const row of parent.querySelectorAll(":scope > [data-row]"))
    existing.set(row.getAttribute("data-row") ?? "", row);
  let previous: Element | null = null;
  for (const row of rows) {
    let el = existing.get(row.id);
    existing.delete(row.id);
    if (el && el.localName !== (row.submenu ? "ui-menu-sub" : "ui-menu-item")) {
      el.remove();
      el = undefined;
    }
    el = drawRow(document, el, row, canToggle);
    place(parent, el, previous ? previous.nextElementSibling : parent.firstElementChild);
    previous = el;
  }
  for (const row of existing.values()) row.remove();
};

/**
 * `<kind-connectors>` fills in its trigger and menu when it has no children. Set `connectors` as a property. With the
 * `can-toggle` attribute a switch fires `toolschange` with `{ connector, tools, enabled }` as `detail.value`: pass the
 * new `connectors` back, or cancel the event. With `can-sign-in`, a connector that needs sign-in fires `signin` with
 * its `id`. Markup you write puts the `ui-menu` inside a `kind-internal-menu`, which styles it, and an empty
 * `ui-menu-content` in `kind-connectors-content` gets the rows.
 */
export function defineConnectors(): void {
  if (customElements.get("kind-connectors")) return;
  defineInternalMenu();
  createParts(connectorsPrimitive, {
    root: {
      tag: "kind-connectors",
      kinds: { canToggle: "boolean", canSignIn: "boolean" },
      // Without the attribute the callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => {
        const { canToggle, canSignIn } = el as KindConnectorsElement;
        return {
          ...(!canToggle && { onToolsChange: undefined }),
          ...(!canSignIn && { onSignIn: undefined }),
        };
      },
      state: {
        open: {
          get: (api) => api.isOpen(),
          set: (api, open) => api.setOpen(!!open),
        },
      },
      api: ["isOpen", "setOpen"],
      render: (el, instance) => {
        if (!el.firstElementChild) el.innerHTML = DEFAULT_PARTS;
        const api = instance.api as ConnectorsApi;
        const draw = () => {
          const state = instance.get() as ConnectorsState;
          const { controller, presentation, open } = api.partState.menu(state);
          const menu = el.querySelector("ui-menu");
          if (menu) {
            if (menu.controller !== controller) menu.controller = controller;
            if (menu.presentation !== presentation) menu.presentation = presentation;
            if (menu.open !== open) menu.open = open;
          }
          const trigger = el.querySelector("kind-connectors-trigger > ui-menu-trigger");
          const props = api.triggerState(state);
          trigger?.toggleAttribute("disabled", props.disabled);
          const button = trigger?.querySelector("button");
          if (button && button.ariaLabel !== props["aria-label"]) button.ariaLabel = props["aria-label"];
          button?.toggleAttribute("data-kind-trigger", props["data-kind-trigger"] === "");
          const count = button?.querySelector("[data-connectors-count]");
          if (count && count.textContent !== String(props.count)) count.textContent = String(props.count);
          const content = el.querySelector("kind-connectors-content > ui-menu-content");
          const rows = api.contentState(state);
          // A content written empty fills itself in, as React's bare `ConnectorsContent` does.
          if (content && !content.firstChild) owned.add(content);
          if (content && owned.has(content) && drawn.get(content) !== rows) {
            drawn.set(content, rows);
            drawRows(content, rows);
          }
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    trigger: { tag: "kind-connectors-trigger", display: "contents" },
    content: { tag: "kind-connectors-content", display: "contents" },
  });
}

export type KindConnectorsEvents = {
  toolschange: UiChangeEvent<ConnectorsToolsChange, ConnectorsChangeReason>;
  signin: CustomEvent<{ value: string }>;
  openchange: UiChangeEvent<boolean, MenuOpenChangeReason>;
};

export interface KindConnectorsElement
  extends UiElement<KindConnectorsEvents>,
    AttributeProperties<typeof connectorsPrimitive, "api" | "connectors" | "open"> {
  /**
   * A connector's `icon` is an image URL, or an element (such as an `svg`) copied into its row. A copy keeps the
   * element's ids, so pass an icon that uses `defs` (gradients, masks) as an image URL.
   */
  connectors?: (NonNullable<ConnectorsOptions["connectors"]>[number] & { icon?: string | Element })[];
  canToggle: boolean;
  canSignIn: boolean;
  open: boolean;
  api: Pick<ConnectorsApi, "isOpen" | "setOpen">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-connectors": KindConnectorsElement;
    "kind-connectors-trigger": HTMLElement;
    "kind-connectors-content": HTMLElement;
  }
}
