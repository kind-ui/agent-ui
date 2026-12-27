import {
  elementMessages,
  type ModelSelectorApi,
  type ModelSelectorListChangeReason,
  type ModelSelectorOptions,
  type ModelSelectorRailState,
  type ModelSelectorState,
  type ModelSelectorValueChangeReason,
  type ModelSelectorVirtualSection,
  modelSelectorPrimitive,
  PICKER_SEARCH,
  type PickerCommandState,
  type PickerOpenChangeReason,
  type PickerOptions,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import "@ui-sdk/web/segmented-control";
import { defineInternalCommand } from "./internal/command.js";
import { drawRow, element, pickerElements, place, write } from "./picker.js";

type ModelIcon = string | Element;

// The rail controls this element made, whose items it draws. Kept across instances, as the picker's parts are.
const ownedRails = new WeakSet<Element>();
// The pins it made, which it takes back out.
const ownedPins = new WeakSet<Element>();
// Uncontrolled pins and recents, which a new instance takes as its defaults when the element returns to the page.
const kept = new WeakMap<Element, Pick<ModelSelectorOptions, "defaultFavorites" | "defaultRecents">>();

const windows = new WeakMap<Element, unknown>();
// What each rail item's glyph was drawn from.
const glyphs = new WeakMap<Element, unknown>();

const setIfChanged = (el: Element, name: string, value: string) => {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
};

const keepLists = (el: Element, state: ModelSelectorState) => {
  const { favorites, recents } = el as Element & ModelSelectorOptions;
  kept.set(el, {
    ...(state.pinning && favorites === undefined && { defaultFavorites: state.favorites }),
    ...(state.recording && recents === undefined && { defaultRecents: state.recents }),
  });
};

/** UI SDK Segmented Control over every model, the pinned ones and each provider, before the search field. */
const drawRail = (el: Element, state: ModelSelectorState, api: ModelSelectorApi) => {
  const content =
    el.querySelector("kind-model-selector-content") ?? el.querySelector("[data-picker-part=content]");
  if (!content) return;
  let rail = content.querySelector(":scope > kind-model-selector-rail");
  if (!state.providerRail) {
    if (rail && ownedRails.has(rail)) rail.remove();
    return;
  }
  // Or the list would focus the rail as it opens.
  if (!content.hasAttribute("initial-focus")) content.setAttribute("initial-focus", PICKER_SEARCH);
  if (!rail) {
    rail = element(el.ownerDocument, "kind-model-selector-rail");
    content.prepend(rail);
  }
  if (!rail.firstElementChild) {
    rail.append(element(el.ownerDocument, "ui-segmented-control", { "data-agent-hidden": "" }));
    ownedRails.add(rail);
  }
  if (!ownedRails.has(rail)) return;
  const control = rail.querySelector<Element & Record<string, unknown>>("ui-segmented-control");
  if (!control) return;
  const { items, defaultValue, "aria-label": label, ...props } = api.railState(state);
  if (control.defaultValue === undefined) control.defaultValue = defaultValue;
  for (const [key, value] of Object.entries(props)) write(control, key, value);
  write(control as unknown as HTMLElement, "ariaLabel", label);
  drawTabs(control, items);
};

const drawTabs = (control: Element, tabs: ModelSelectorRailState["items"]) => {
  const document = control.ownerDocument;
  const items = new Map<string, Element>();
  for (const item of control.querySelectorAll(":scope > ui-segmented-control-item"))
    items.set(item.getAttribute("value") ?? "", item);
  let previous: Element | null = null;
  for (const tab of tabs) {
    let item = items.get(tab.value);
    items.delete(tab.value);
    if (!item) {
      item = element(document, "ui-segmented-control-item", {
        value: tab.value,
        "data-picker-tab": tab.kind,
      });
      item.append(
        element(document, "span", { "data-picker-tab-icon": "", "aria-hidden": "true" }),
        element(document, "span", { "data-picker-meta-label": "" }),
      );
    }
    setIfChanged(item, "title", tab.label);
    const text = item.querySelector(":scope > [data-picker-meta-label]");
    if (text && text.textContent !== tab.label) text.textContent = tab.label;
    const icon = item.querySelector(":scope > [data-picker-tab-icon]");
    const glyph = tab.kind === "group" ? (tab.icon ?? tab.initial) : undefined;
    if (icon && glyphs.get(icon) !== glyph) {
      glyphs.set(icon, glyph);
      if (typeof tab.icon === "string")
        icon.replaceChildren(element(document, "img", { alt: "", src: tab.icon }));
      else icon.replaceChildren(tab.icon instanceof Element ? tab.icon.cloneNode(true) : tab.initial);
    }
    place(control, item, previous ? previous.nextElementSibling : control.firstElementChild);
    previous = item;
  }
  for (const item of items.values()) item.remove();
};

/**
 * Only the rows near view, in the `rows` part the list scrolls, which is as tall as every row, each placed where it sits
 * in the whole list.
 */
const drawVirtual = (
  part: Element,
  commandState: PickerCommandState,
  state: ModelSelectorState,
  api: ModelSelectorApi,
) => {
  const command = part.querySelector("ui-command");
  const list = command?.querySelector<HTMLElement>("ui-command-list");
  if (!command || !list) return;
  let rows = list.querySelector(":scope > kind-model-selector-rows");
  if (!commandState.virtual) {
    if (!rows) return;
    write(command as Element & { items?: unknown }, "items", undefined);
    rows.remove();
    return;
  }
  if (!rows) {
    rows = element(part.ownerDocument, "kind-model-selector-rows");
    list.replaceChildren(rows);
  }
  const shown = api.virtualState(state);
  if (windows.get(rows) === shown) return;
  windows.set(rows, shown);
  drawWindow(rows, shown.sections);
};

const drawWindow = (list: Element, sections: ModelSelectorVirtualSection[]) => {
  const document = list.ownerDocument;
  const shownRows = new Set(sections.flatMap((section) => section.rows.map(({ row }) => row.option.value)));
  const shownGroups = new Set(sections.map((section) => section.key));
  // Rows that left go first, so the ones that stay aren't moved past them.
  const items = new Map<string, Element>();
  for (const item of list.querySelectorAll("ui-command-item")) {
    const value = item.getAttribute("value") ?? "";
    if (shownRows.has(value)) items.set(value, item);
    else item.remove();
  }
  const groups = new Map<string, Element>();
  for (const group of list.querySelectorAll(":scope > ui-command-group")) {
    const key = group.getAttribute("data-section") ?? "";
    if (shownGroups.has(key)) groups.set(key, group);
    else group.remove();
  }
  if (!sections.some((section) => section.separatorStart !== undefined))
    list.querySelector(":scope > ui-command-separator")?.remove();
  let previous: Element | null = null;
  const next = () => (previous ? previous.nextElementSibling : list.firstElementChild);
  for (const section of sections) {
    let separator = list.querySelector<HTMLElement>(`:scope > ui-command-separator`);
    if (section.separatorStart !== undefined) {
      separator ??= element(document, "ui-command-separator") as HTMLElement;
      separator.style.top = `${section.separatorStart}px`;
      place(list, separator, next());
      previous = separator;
    }
    let group = groups.get(section.key);
    group ??= element(document, "ui-command-group", { "data-section": section.key });
    write(group as HTMLElement, "ariaLabel", section.label ?? null);
    place(list, group, next());
    previous = group;
    let label = group.querySelector<HTMLElement>(":scope > [data-picker-virtual-label]");
    if (section.labelStart === undefined) label?.remove();
    else {
      label ??= element(document, "span", {
        "data-picker-virtual-label": "",
        "aria-hidden": "true",
      }) as HTMLElement;
      if (label.textContent !== section.label) label.textContent = section.label ?? "";
      label.style.top = `${section.labelStart}px`;
      place(group, label, group.firstElementChild);
    }
    let last: Element | null = label && section.labelStart !== undefined ? label : null;
    for (const { row, start, position } of section.rows) {
      const item = drawRow(document, items, row, "kind-model-selector-item") as HTMLElement;
      setIfChanged(item, "index", String(position));
      item.style.top = `${start}px`;
      place(group, item, last ? last.nextElementSibling : group.firstElementChild);
      last = item;
    }
  }
};

/** Each model row's pin, before its check, while models can be pinned. */
const drawPins = (el: Element, state: ModelSelectorState, api: ModelSelectorApi) => {
  const document = el.ownerDocument;
  for (const item of el.querySelectorAll("kind-model-selector-command kind-model-selector-item")) {
    const row = api.itemState(state, item.getAttribute("value") ?? "")?.row;
    let pin = item.querySelector("kind-model-selector-pin");
    if (!state.pinning || row?.kind !== "item" || row.opens) {
      if (pin && ownedPins.has(pin)) pin.remove();
      continue;
    }
    if (!pin) {
      const mark = item.querySelector(":scope > [data-picker-mark]");
      if (!mark) continue;
      pin = element(document, "kind-model-selector-pin", { value: row.option.value });
      ownedPins.add(pin);
      item.insertBefore(pin, mark);
    }
    if (!pin.firstElementChild)
      pin.append(element(document, "span", { "data-picker-pin-mark": "", "aria-hidden": "true" }));
    const { pinned, title, pinnedLabel } = api.pinState(state, row.option.value);
    const mark = pin.querySelector("[data-picker-pin-mark]");
    if (mark) setIfChanged(mark, "title", title);
    let suffix = pin.querySelector(":scope > [data-picker-meta-label]");
    if (!pinned) suffix?.remove();
    else {
      if (!suffix) {
        suffix = element(document, "span", { "data-picker-meta-label": "" });
        pin.append(suffix);
      }
      if (suffix.textContent !== `, ${pinnedLabel}`) suffix.textContent = `, ${pinnedLabel}`;
    }
  }
};

/**
 * `<kind-model-selector>` fills in its trigger and list when it has no children. Set `models`, `actions` and `value`
 * as properties; choosing a model fires `modelchange` with its id as `detail.value`, and with `can-run`, an action
 * fires `modelaction` with its `id`. Set the `favorites`, `defaultFavorites` or `storage` property to pin models, which
 * fires `favoriteschange`, and `provider-rail` to narrow the list by provider.
 */
export function defineModelSelector(): void {
  if (customElements.get("kind-model-selector")) return;
  defineInternalCommand();
  createParts(
    modelSelectorPrimitive,
    pickerElements<typeof modelSelectorPrimitive>(
      "kind-model-selector",
      { onValueChange: "modelchange", onAction: "modelaction" },
      {
        api: ["isOpen", "setOpen", "getValue", "getFavorites"],
        state: {
          open: { get: (api) => api.isOpen(), set: (api, open) => api.setOpen(!!open) },
          value: { get: (api) => api.getValue(), set: (api, value) => api.setSelection(value) },
        },
        parts: {
          rail: { tag: "kind-model-selector-rail" },
          pin: "kind-model-selector-pin",
          rows: "kind-model-selector-rows",
        },
        list: (command, commandState, state, api) =>
          drawVirtual(command, commandState, state as ModelSelectorState, api as ModelSelectorApi),
        draw: (el, state, api) => {
          drawRail(el, state as ModelSelectorState, api as ModelSelectorApi);
          drawPins(el, state as ModelSelectorState, api as ModelSelectorApi);
          keepLists(el, state as ModelSelectorState);
        },
        options: (el) => ({ ...kept.get(el), messages: elementMessages(el) }),
      },
    ),
  );
}

export type KindModelSelectorEvents = {
  modelchange: UiChangeEvent<string | string[], ModelSelectorValueChangeReason>;
  modelaction: UiChangeEvent<string, ModelSelectorValueChangeReason>;
  openchange: UiChangeEvent<boolean, PickerOpenChangeReason>;
  favoriteschange: UiChangeEvent<string[], ModelSelectorListChangeReason>;
  recentschange: UiChangeEvent<string[], ModelSelectorListChangeReason>;
};

export interface KindModelSelectorElement
  extends UiElement<KindModelSelectorEvents>,
    AttributeProperties<
      typeof modelSelectorPrimitive,
      "api" | "models" | "actions" | "value" | "defaultValue" | "open"
    > {
  /**
   * A model's `icon` is an image URL, or an element (such as an `svg`) copied into its row and the trigger. A copy
   * keeps the element's ids, so pass a logo that uses `defs` (gradients, masks) as an image URL.
   */
  models?: (Omit<NonNullable<ModelSelectorOptions["models"]>[number], "icon"> & { icon?: ModelIcon })[];
  actions?: (Omit<NonNullable<PickerOptions["actions"]>[number], "icon"> & { icon?: ModelIcon })[];
  /** Keeps the favorites and recents, from UI SDK's `createLocalStorage`. */
  storage?: ModelSelectorOptions["storage"];
  messages?: ModelSelectorOptions["messages"];
  labels?: ModelSelectorOptions["labels"];
  get value(): string | string[] | null;
  set value(value: string | string[]);
  defaultValue?: string | string[] | null;
  open: boolean;
  /** Whether a person can run the `actions`, which fires `modelaction`. */
  canRun: boolean;
  api: Pick<ModelSelectorApi, "isOpen" | "setOpen" | "getValue" | "getFavorites">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-model-selector": KindModelSelectorElement;
    "kind-model-selector-trigger": HTMLElement;
    "kind-model-selector-content": HTMLElement;
    "kind-model-selector-viewport": HTMLElement;
    "kind-model-selector-command": HTMLElement;
    "kind-model-selector-item": HTMLElement;
    "kind-model-selector-note": HTMLElement;
    "kind-model-selector-rail": HTMLElement;
    "kind-model-selector-pin": HTMLElement;
    "kind-model-selector-rows": HTMLElement;
  }
}
