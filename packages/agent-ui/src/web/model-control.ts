import {
  type ModelControlApi,
  type ModelControlChangeReason,
  type ModelControlContextWindowChangeReason,
  type ModelControlEffortChangeReason,
  type ModelControlOptions,
  type ModelControlState,
  type ModelControlTriggerState,
  modelControlPrimitive,
  type SettingsMenuChangeReason,
  type SettingsMenuContentState,
} from "@kind-ui/agent-ui/core";
import type { MenuOpenChangeReason } from "@ui-sdk/core/menu";
import { createParts } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import { defineInternalMenu, menuElement as element, menuIcon } from "./internal/menu.js";
import { defineKbd } from "./kbd.js";
import { drawSettingsRows } from "./settings-menu.js";

const DEFAULT_PARTS = `<kind-internal-menu><ui-menu><kind-model-control-trigger><ui-menu-trigger><button type="button" data-agent-hidden></button></ui-menu-trigger></kind-model-control-trigger><kind-model-control-content><ui-menu-content side-offset="6" align="start"></ui-menu-content></kind-model-control-content></ui-menu></kind-internal-menu>`;

// Buttons and contents this element filled in, and so draws. One someone wrote keeps its own, as React's children do.
// Kept across instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();
const drawnTriggers = new WeakMap<
  Element,
  { icon: unknown; hasEffort: boolean; harness: string | undefined; shortcut: string | undefined }
>();
const triggerAttributes = new WeakMap<Element, Map<string, string | null>>();
const drawnContents = new WeakMap<Element, SettingsMenuContentState>();

const drawTrigger = (button: Element, { model, effort, shortcut }: ModelControlTriggerState) => {
  const document = button.ownerDocument;
  const shape = drawnTriggers.get(button);
  const hasEffort = effort !== undefined;
  if (
    !shape ||
    shape.icon !== model.icon ||
    shape.hasEffort !== hasEffort ||
    shape.harness !== model.harness ||
    shape.shortcut !== shortcut
  ) {
    drawnTriggers.set(button, { icon: model.icon, hasEffort, harness: model.harness, shortcut });
    const parts: (Node | string)[] = [];
    if (model.icon !== undefined) parts.push(menuIcon(document, model.icon));
    if (model.harness)
      parts.push(
        element(document, "span", { "data-kind-badge": "", "data-model-control-harness": "" }, model.harness),
      );
    parts.push(element(document, "span", { "data-model-control-model": "" }));
    if (hasEffort) parts.push(" ", element(document, "span", { "data-model-control-effort": "" }));
    if (shortcut) {
      const hint = element(document, "kind-kbd", { keys: shortcut, "aria-hidden": "true" });
      hint.append(document.createElement("kbd"));
      parts.push(hint);
    }
    parts.push(element(document, "span", { "data-menu-chevron": "" }));
    button.replaceChildren(...parts);
  }
  const name = button.querySelector("[data-model-control-model]");
  if (name && name.textContent !== model.label) name.textContent = model.label;
  const label = button.querySelector("[data-model-control-effort]");
  if (effort && label && label.textContent !== effort.label) label.textContent = effort.label;
};

const setTriggerAttributes = (button: Element, attributes: ModelControlTriggerState["attributes"]) => {
  const previous = triggerAttributes.get(button) ?? new Map<string, string | null>();
  const next = new Map<string, string | null>();
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined) continue;
    next.set(name, previous.has(name) ? (previous.get(name) ?? null) : button.getAttribute(name));
    const text = String(value);
    if (button.getAttribute(name) !== text) button.setAttribute(name, text);
  }
  for (const [name, value] of previous) {
    if (next.has(name)) continue;
    if (value === null) button.removeAttribute(name);
    else button.setAttribute(name, value);
  }
  triggerAttributes.set(button, next);
};

/** The element a Model Control's root is: its `can-run` attribute, read into the options. */
type ModelControlRootElement = HTMLElement & { canRun?: boolean; canChangeMultiple?: boolean };

/**
 * `<kind-model-control>` fills in its trigger and menu when it has no children. Set `models`, `levels`,
 * `contextWindows`, `actions` and `settings` as properties; choosing a model fires `modelchange`, an effort
 * `effortchange`, a context window `contextwindowchange`, another setting `valueschange`, and with `can-run`, an
 * action fires `modelaction` with its `id`.
 */
export function defineModelControl(): void {
  if (customElements.get("kind-model-control")) return;
  defineInternalMenu();
  defineKbd();
  createParts(modelControlPrimitive, {
    root: {
      tag: "kind-model-control",
      kinds: { canRun: "boolean", canChangeMultiple: "boolean" },
      // A `false` property otherwise reads as a missing attribute.
      defaults: { icons: true },
      options: (el) => {
        const root = el as ModelControlRootElement;
        return {
          ...(!root.canRun && { onAction: undefined }),
          ...(!root.canChangeMultiple && { onMultipleChange: undefined }),
        };
      },
      state: {
        open: { get: (api) => api.isOpen(), set: (api, open) => api.setOpen(!!open) },
        openRow: {
          get: (api) => api.getOpenRow(),
          set: (api, row) => api.setOpenRow(row == null ? null : String(row)),
        },
        model: { get: (api) => api.getModel(), set: (api, model) => api.setValues({ model: String(model) }) },
        effort: {
          get: (api) => api.getEffort(),
          set: (api, effort) => api.setValues({ effort: String(effort) }),
        },
        contextWindow: {
          get: (api) => api.getContextWindow(),
          set: (api, value) => api.setValues({ "context-window": String(value) }),
        },
        values: {
          get: (api) => api.getValues(),
          set: (api, values) => api.setValues((values ?? {}) as Record<string, boolean | string>),
        },
      },
      events: {
        onModelChange: "modelchange",
        onEffortChange: "effortchange",
        onContextWindowChange: "contextwindowchange",
        onAction: "modelaction",
        onOpenRowChange: "modelrowchange",
        onMultipleChange: "multiplechange",
      },
      api: [
        "isOpen",
        "setOpen",
        "getOpenRow",
        "setOpenRow",
        "getModel",
        "getEffort",
        "getContextWindow",
        "getValues",
        "setValues",
      ],
      render: (el, instance) => {
        if (!el.firstElementChild) el.innerHTML = DEFAULT_PARTS;
        const api = instance.api as ModelControlApi;
        let wasOpen = false;
        let opening: number | undefined;
        let content: Element | null = null;
        const draw = () => {
          const state = instance.get() as ModelControlState;
          const { controller, presentation, open } = api.partState.menu(state);
          const menu = el.querySelector("ui-menu");
          if (menu) {
            content =
              menu.querySelector(
                ":scope > kind-model-control-content > ui-menu-content, :scope > ui-menu-viewport > ui-menu-content",
              ) ?? (content && menu.contains(content) ? content : null);
            if (menu.controller !== controller) menu.controller = controller;
            if (menu.presentation !== presentation) menu.presentation = presentation;
            if (menu.open !== open) menu.open = open;
          }
          if (open && !wasOpen) {
            // Opening a submenu before Menu places its initial focus closes it again.
            opening = requestAnimationFrame(() => {
              opening = undefined;
              draw();
            });
          }
          wasOpen = open;
          const trigger = el.querySelector("kind-model-control-trigger > ui-menu-trigger");
          const props = api.triggerState(state);
          trigger?.toggleAttribute("disabled", props.disabled);
          const button = trigger?.querySelector("button");
          if (button && button.ariaLabel !== props["aria-label"]) button.ariaLabel = props["aria-label"];
          button?.toggleAttribute("data-kind-trigger", props["data-kind-trigger"] === "");
          // A button written empty fills itself in, as React's bare `ModelControlTrigger` does.
          if (button && !button.firstChild) owned.add(button);
          if (button && owned.has(button)) {
            drawTrigger(button, props);
            setTriggerAttributes(button, props.attributes);
          } else if (button) {
            const keys = props.attributes["aria-keyshortcuts"];
            setTriggerAttributes(button, keys ? { "aria-keyshortcuts": keys } : {});
          }
          const rows: SettingsMenuContentState = api.contentState(state);
          if (content && !content.firstChild) owned.add(content);
          if (content && owned.has(content) && opening === undefined && drawnContents.get(content) !== rows) {
            drawnContents.set(content, rows);
            if (content.ariaLabel !== (rows.menuLabel ?? null)) content.ariaLabel = rows.menuLabel ?? null;
            drawSettingsRows(content, rows);
          }
        };
        draw();
        const unsubscribe = instance.subscribe(draw);
        return () => {
          unsubscribe();
          if (opening !== undefined) cancelAnimationFrame(opening);
        };
      },
    },
    trigger: { tag: "kind-model-control-trigger", display: "contents" },
    content: { tag: "kind-model-control-content", display: "contents" },
  });
}

export type KindModelControlEvents = {
  modelchange: UiChangeEvent<string, ModelControlChangeReason>;
  effortchange: UiChangeEvent<string, ModelControlEffortChangeReason>;
  contextwindowchange: UiChangeEvent<string, ModelControlContextWindowChangeReason>;
  valueschange: UiChangeEvent<Record<string, boolean | string>, SettingsMenuChangeReason> & {
    detail: { id: string };
  };
  modelaction: UiChangeEvent<string, ModelControlChangeReason>;
  openchange: UiChangeEvent<boolean, MenuOpenChangeReason>;
  modelrowchange: UiChangeEvent<string | null, MenuOpenChangeReason>;
  multiplechange: UiChangeEvent<NonNullable<ModelControlOptions["multiple"]>, ModelControlChangeReason>;
};

type Icon = string | Element;

export interface KindModelControlElement
  extends UiElement<KindModelControlEvents>,
    AttributeProperties<
      typeof modelControlPrimitive,
      | "api"
      | "models"
      | "levels"
      | "contextWindows"
      | "actions"
      | "settings"
      | "lockedRows"
      | "model"
      | "effort"
      | "contextWindow"
      | "values"
      | "open"
      | "openRow"
      | "multiple"
      | "rowShortcuts"
      | "triggerProps"
    > {
  /**
   * A model's `icon` is an image URL, or an element (such as an `svg`) copied into its row and the trigger. A copy
   * keeps the element's ids, so pass a logo that uses `defs` (gradients, masks) as an image URL. Without one, it shows
   * its family's mark unless `icons` is `false`.
   */
  models?: (Omit<NonNullable<ModelControlOptions["models"]>[number], "icon"> & { icon?: Icon })[];
  levels?: ModelControlOptions["levels"];
  contextWindows?: ModelControlOptions["contextWindows"];
  lockedRows?: ModelControlOptions["lockedRows"];
  actions?: (Omit<NonNullable<ModelControlOptions["actions"]>[number], "icon"> & { icon?: Icon })[];
  /** More rows: toggles before Model, choices after Context window. */
  settings?: (NonNullable<ModelControlOptions["settings"]>[number] & { icon?: Icon })[];
  /** The chosen model's `id`. Setting it chooses one and fires no event, as a native `value` does. */
  get model(): string | null;
  set model(id: string);
  /** The effort level the chosen model uses. Setting it chooses one and fires no event, as a native `value` does. */
  get effort(): string | null;
  set effort(level: string);
  /** The context window the chosen model uses. Setting it chooses one and fires no event, as a native `value` does. */
  get contextWindow(): string | null;
  set contextWindow(value: string);
  /** The other settings' values by `id`. Setting it changes each that differs and fires no event. */
  values: Record<string, boolean | string>;
  defaultValues?: Record<string, boolean | string>;
  open: boolean;
  openRow: string | null;
  multiple?: ModelControlOptions["multiple"];
  rowShortcuts?: ModelControlOptions["rowShortcuts"];
  triggerProps?: ModelControlOptions["triggerProps"];
  /** Whether a person can run the `actions`, which fires `modelaction`. */
  canRun: boolean;
  canChangeMultiple: boolean;
  api: Pick<
    ModelControlApi,
    | "isOpen"
    | "setOpen"
    | "getOpenRow"
    | "setOpenRow"
    | "getModel"
    | "getEffort"
    | "getContextWindow"
    | "getValues"
    | "setValues"
  >;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-model-control": KindModelControlElement;
    "kind-model-control-trigger": HTMLElement;
    "kind-model-control-content": HTMLElement;
  }
}
