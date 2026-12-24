import type {
  CardBlock,
  ListBlock,
  NodeRef,
  RowBlock,
  SurfaceButtonState,
  SurfaceCheckBoxState,
  SurfaceChoicePickerState,
  SurfaceField,
  SurfaceState,
  SurfaceTextFieldState,
  SurfaceTextState,
} from "@kind-ui/agent-ui/experimental/genui/surface";
import "@ui-sdk/web/input";
import "@ui-sdk/web/password-input";
import { defineInternalCheckbox } from "../internal/checkbox.js";
import { defineInternalRadio } from "../internal/radio.js";
import { defineInternalTextarea } from "../internal/textarea.js";
import {
  arrange,
  attribute,
  element,
  part,
  type SurfaceBlock,
  type SurfaceBlocks,
  type SurfaceDrawn,
  text,
  wrappedPart,
  write,
} from "./surface.js";

const dataOf = <Data>(state: SurfaceState, key: string) =>
  (Object.hasOwn(state.nodes, key) ? state.nodes[key]?.data : undefined) as Data;

// Lucide's check, as Question's checkboxes draw it.
export const CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;

const checkIndicator = (tag: string) => {
  const indicator = element(tag);
  indicator.innerHTML = CHECK;
  return indicator;
};

/** Names a field's control, and ties it to the messages of its checks that fail. */
export function describe(control: Element, field: SurfaceField) {
  const failing = field.errors.length > 0;
  attribute(control, "aria-label", field.labelId ? undefined : field.name);
  attribute(control, "aria-labelledby", field.labelId);
  attribute(control, "aria-description", field.description);
  attribute(control, "aria-describedby", failing ? field.errorId : undefined);
  attribute(control, "aria-invalid", failing ? "true" : undefined);
}

/**
 * A field's visible label and the messages of its checks that fail, which come and go around its controls.
 */
export function fieldFrame(el: HTMLElement, labelled = true) {
  const label = element("label", { "data-genui-label": "" });
  const errors = element("span", { "data-genui-errors": "" });
  return {
    update: (field: SurfaceField) => {
      if (labelled && field.label) {
        text(label, field.label);
        attribute(label, "id", field.labelId);
        attribute(label, "for", field.controlId);
        if (label.parentNode !== el) el.prepend(label);
      } else label.remove();
      if (field.errors.length > 0) {
        errors.id = field.errorId;
        text(errors, field.errors.join(" "));
        if (el.lastChild !== errors) el.append(errors);
      } else errors.remove();
    },
    /** Where controls go: before the errors while they show. */
    anchor: () => (errors.parentNode === el ? errors : null),
  };
}

const still = () => {};

const Text: SurfaceBlock = (key, { api }) => {
  const el = part("kind-surface-text", key);
  const markdown = element("kind-markdown");
  el.append(markdown);
  return {
    element: el,
    update: (state) => {
      const { text: source, extensions } = api.blockState(key, "Text", state) as SurfaceTextState;
      write(markdown, "extensions", extensions);
      write(markdown, "source", source);
    },
  };
};

const media =
  (tag: string, native?: string): SurfaceBlock =>
  (key) => ({ element: native ? wrappedPart(tag, key, native)[0] : part(tag, key), update: still });

const container =
  (tag: string, children: (state: SurfaceState, key: string) => (NodeRef | null)[]): SurfaceBlock =>
  (key, drawing) => {
    const el = part(tag, key);
    return { element: el, update: (state) => drawing.place(el, children(state, key)) };
  };

const List: SurfaceBlock = (key, drawing) => {
  const el = part("kind-surface-list", key);
  const items = new Map<string, HTMLElement>();
  return {
    element: el,
    update: (state) => {
      const { children } = dataOf<ListBlock>(state, key);
      const keys = new Set(children.map((node) => node.key));
      for (const [each, item] of items)
        if (!keys.has(each)) {
          item.remove();
          items.delete(each);
        }
      arrange(
        el,
        children.map((node) => {
          let item = items.get(node.key);
          if (!item) {
            item = part("kind-surface-list-item", node.key);
            items.set(node.key, item);
          }
          drawing.place(item, [node]);
          return item;
        }),
      );
    },
  };
};

const PENDING_MARK = {
  "data-kind-pending-mark": "",
  "data-status-mark": "",
  "data-status": "running",
  "aria-hidden": "true",
};

const Button: SurfaceBlock = (key, drawing) => {
  const [part_, button] = wrappedPart("kind-surface-button", key, "button");
  // The mark shows only while the button's call is pending (controls.css).
  button.append(element("span", PENDING_MARK));
  return {
    element: part_,
    update: (state) => {
      const { child } = drawing.api.blockState(key, "Button", state) as SurfaceButtonState;
      drawing.place(button, [child]);
    },
  };
};

/** A field whose controls are built again when its controller changes, so each starts from its default. */
const fieldBlock =
  <Field extends SurfaceField & { controller: unknown }>(
    tag: string,
    type: string,
    build: (field: Field) => Element,
    sync: (control: Element, field: Field) => void,
    labelled = true,
  ): SurfaceBlock =>
  (key, { api }) => {
    const el = part(tag, key);
    const frame = fieldFrame(el, labelled);
    let controller: unknown;
    let control: Element | undefined;
    return {
      element: el,
      update: (state) => {
        const field = api.blockState(key, type, state) as Field;
        frame.update(field);
        if (field.controller !== controller) {
          controller = field.controller;
          control?.remove();
          control = build(field);
          el.insertBefore(control, frame.anchor());
        }
        sync(control as Element, field);
      },
    };
  };

const TextField = fieldBlock<SurfaceTextFieldState>(
  "kind-surface-text-field",
  "TextField",
  (field) => {
    const props = { controller: field.controller, defaultValue: field.defaultValue };
    if (field.kind === "textarea")
      return element(
        "kind-internal-textarea",
        {},
        Object.assign(element("ui-textarea", {}, element("textarea", { rows: "3" })), props),
      );
    if (field.kind === "password")
      // Hidden from agents, so only a person types a secret.
      return Object.assign(
        element(
          "ui-password-input",
          { autocomplete: "off", "data-agent-hidden": "" },
          element("input", { type: "password" }),
          element("ui-password-input-toggle", {}, element("button", { "aria-label": "Show password" })),
        ),
        props,
      );
    return Object.assign(element("ui-input", {}, element("input")), props);
  },
  (control, field) => {
    const input = control.querySelector("input, textarea") as Element;
    attribute(input, "id", field.controlId);
    if (field.kind === "password") write(control, "readOnly", field.readOnly);
    else attribute(input, "readonly", field.readOnly ? "" : undefined);
    attribute(input, "placeholder", field.placeholder);
    attribute(input, "inputmode", field.inputMode);
    describe(input, field);
  },
);

const CheckBox = fieldBlock<SurfaceCheckBoxState>(
  "kind-surface-check-box",
  "CheckBox",
  (field) => {
    const box = Object.assign(element("ui-checkbox", {}, checkIndicator("ui-checkbox-indicator")), {
      controller: field.controller,
      defaultChecked: field.defaultChecked,
    });
    return element(
      "label",
      { "data-genui-option": "" },
      element("kind-internal-checkbox", {}, box),
      element("span"),
    );
  },
  (control, field) => {
    const box = control.querySelector("ui-checkbox") as Element;
    write(box, "readOnly", field.readOnly);
    describe(box, field);
    const label = control.lastElementChild as Element;
    text(label, field.label);
    attribute(label, "id", field.labelId);
  },
  false,
);

const sameOptions = (a: SurfaceChoicePickerState["options"], b: SurfaceChoicePickerState["options"]) =>
  a.length === b.length &&
  a.every((option, index) => option.value === b[index]?.value && option.label === b[index]?.label);

function choices(field: SurfaceChoicePickerState): Element {
  const radio = field.kind === "radio";
  const group = element(
    radio ? "ui-radio-group" : "ui-checkbox-group",
    {},
    ...field.options.map((option) =>
      element(
        "label",
        { "data-genui-option": "" },
        element(
          radio ? "ui-radio" : "ui-checkbox",
          { value: option.value },
          ...(field.chips
            ? []
            : [radio ? element("ui-radio-indicator") : checkIndicator("ui-checkbox-indicator")]),
        ),
        element("span", {}, option.label),
      ),
    ),
  );
  Object.assign(group, { controller: field.controller, defaultValue: field.defaultValue });
  // A chip is its label: no internal wrapper, whose utilities would outrank the chip's own styles.
  if (field.chips) return element("span", {}, group);
  return element(radio ? "kind-internal-radio" : "kind-internal-checkbox", {}, group);
}

const ChoicePicker: SurfaceBlock = (key, drawing) => {
  const el = part("kind-surface-choice-picker", key);
  const frame = fieldFrame(el);
  let controller: unknown;
  let options: SurfaceChoicePickerState["options"] = [];
  let chips = false;
  let filter: Element | undefined;
  let control: Element | undefined;
  const update = (state: SurfaceState) => {
    const field = drawing.api.blockState(key, "ChoicePicker", state) as SurfaceChoicePickerState;
    frame.update(field);
    if ((filter as { controller?: unknown } | undefined)?.controller !== field.filter) {
      filter?.remove();
      filter = field.filter
        ? Object.assign(
            element("ui-input", {}, element("input", { placeholder: "Filter", "data-genui-filter": "" })),
            { controller: field.filter },
          )
        : undefined;
    }
    if (
      !control ||
      field.controller !== controller ||
      field.chips !== chips ||
      !sameOptions(field.options, options)
    ) {
      chips = field.chips;
      controller = field.controller;
      options = field.options;
      control?.remove();
      if (field.kind === "select") {
        control = undefined;
        void loadLazy().then((module) => {
          // Options may have changed, or the node gone, while the Select loaded: build from the field as it is.
          const now = drawing.api.blockState(
            key,
            "ChoicePicker",
            drawing.state(),
          ) as SurfaceChoicePickerState;
          if (control || now.kind !== "select" || now.options !== options) return;
          control = module.selectChoices(now);
          update(drawing.state());
        });
      } else control = choices(field);
    }
    if (!control) return;
    arrange(el, filter ? [filter, control] : [control], frame.anchor());
    if (filter) attribute(filter.firstElementChild as Element, "aria-label", `Filter ${field.name}`);
    const group = control.querySelector(":scope > *") as Element;
    write(group, "readOnly", field.readOnly);
    if (field.kind === "select") {
      write(group, "value", field.defaultValue);
      describe(group.querySelector("ui-select-trigger > button") as Element, field);
      return;
    }
    describe(group, field);
    const shown = new Set(field.shown);
    field.options.forEach((option, index) => {
      const label = group.children[index] as HTMLElement | undefined;
      if (label) label.hidden = !shown.has(option);
    });
  };
  return { element: el, update };
};

let lazyModule: Promise<typeof import("./blocks.lazy.js")> | undefined;
const loadLazy = () => (lazyModule ??= import("./blocks.lazy.js"));

const lazyBlock =
  (name: "Tabs" | "Modal" | "DateTimeInput" | "Slider", tag: string): SurfaceBlock =>
  (key, drawing) => {
    const el = part(tag, key);
    // The node may have left, or become an error, while its block loaded.
    const shown = (state: SurfaceState) => {
      const view = Object.hasOwn(state.nodes, key) ? state.nodes[key] : undefined;
      return view?.type === name && view.error === undefined;
    };
    let update: ((state: SurfaceState) => void) | undefined;
    void loadLazy().then((module) => {
      if (!shown(drawing.state())) return;
      update = module[name](el, key, drawing);
      update(drawing.state());
    });
    return { element: el, update: (state) => shown(state) && update?.(state) } satisfies SurfaceDrawn;
  };

/**
 * The basic catalog's 18 blocks. Tabs, Modal, DateTimeInput, Slider and a ChoicePicker's Select load on first use,
 * since a chat bundles their tabs, dialog, fields and list nowhere else.
 */
export const basicBlocks: SurfaceBlocks = {
  Text,
  Image: media("kind-surface-image", "img"),
  Icon: media("kind-surface-icon"),
  Video: media("kind-surface-video", "video"),
  AudioPlayer: media("kind-surface-audio-player", "audio"),
  Row: container("kind-surface-row", (state, key) => dataOf<RowBlock>(state, key).children),
  Column: container("kind-surface-column", (state, key) => dataOf<RowBlock>(state, key).children),
  List,
  Card: container("kind-surface-card", (state, key) => [dataOf<CardBlock>(state, key).child]),
  Tabs: lazyBlock("Tabs", "kind-surface-tabs"),
  Modal: lazyBlock("Modal", "kind-surface-modal"),
  Divider: media("kind-surface-divider"),
  Button,
  TextField,
  CheckBox,
  ChoicePicker,
  Slider: lazyBlock("Slider", "kind-surface-slider"),
  DateTimeInput: lazyBlock("DateTimeInput", "kind-surface-date-time-input"),
};

/** Registers the internal wrappers the basic blocks draw. */
export function defineBasicBlocks(): void {
  defineInternalCheckbox();
  defineInternalRadio();
  defineInternalTextarea();
}
