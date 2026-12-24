import type {
  SurfaceChoicePickerState,
  SurfaceDateTimeState,
  SurfaceModalState,
  SurfaceSliderState,
  SurfaceState,
  TabsBlock,
} from "@kind-ui/agent-ui/experimental/genui/surface";
import "@ui-sdk/web/date-input";
import { defineInternalDialog } from "../internal/dialog.js";
import { defineInternalSelect } from "../internal/select.js";
import { defineInternalSlider } from "../internal/slider.js";
import { defineInternalTabs } from "../internal/tabs.js";
import { defineInternalTimeInput } from "../internal/time-input.js";
import { CHECK, describe, fieldFrame } from "./blocks.basic.js";
import { arrange, attribute, element, type SurfaceDrawing, text, write } from "./surface.js";

defineInternalDialog();
defineInternalSelect();
defineInternalSlider();
defineInternalTabs();
defineInternalTimeInput();

type Fill = (el: HTMLElement, key: string, drawing: SurfaceDrawing) => (state: SurfaceState) => void;

// A press on the trigger opens the dialog (the core hears it), so the trigger block stays the agent's own button.
export const Modal: Fill = (el, key, drawing) => {
  const trigger = element("span", { "data-genui-trigger": "" });
  const close = element("ui-dialog-close", {}, element("button", { type: "button" }, "Close"));
  const content = element("ui-dialog-content", { hidden: "" }, close);
  const dialog = element("ui-dialog", {}, element("ui-dialog-backdrop", { hidden: "" }), content);
  let appended = false;
  return (state) => {
    const block = drawing.api.blockState(key, "Modal", state) as SurfaceModalState;
    trigger.id = block.triggerId;
    write(dialog, "open", block.open);
    attribute(content, "aria-label", block.label);
    attribute(content, "aria-labelledby", block.label ? undefined : block.triggerId);
    if (!appended) {
      appended = true;
      el.append(trigger, element("kind-internal-dialog", {}, dialog));
    }
    drawing.place(trigger, [block.trigger]);
    drawing.place(content, [block.content], close);
  };
};

// Two halves under one label are told apart by name.
const half = (input: Element, part: string, field: SurfaceDateTimeState) =>
  describe(
    input,
    field.date && field.time ? { ...field, labelId: undefined, name: `${field.name}, ${part}` } : field,
  );

export const DateTimeInput: Fill = (el, key, drawing) => {
  const frame = fieldFrame(el);
  const inputs = element("span", { "data-genui-inputs": "" });
  let date: Element | undefined;
  let time: Element | undefined;
  return (state) => {
    const field = drawing.api.blockState(key, "DateTimeInput", state) as SurfaceDateTimeState;
    frame.update(field);
    if ((date as { controller?: unknown } | undefined)?.controller !== field.date) {
      date?.remove();
      date = field.date
        ? Object.assign(element("ui-date-input"), { controller: field.date, defaultValue: field.defaultDate })
        : undefined;
    }
    if ((time?.firstElementChild as { controller?: unknown } | null | undefined)?.controller !== field.time) {
      time?.remove();
      time = field.time
        ? element(
            "kind-internal-time-input",
            {},
            Object.assign(element("ui-time-input"), {
              controller: field.time,
              defaultValue: field.defaultTime,
            }),
          )
        : undefined;
    }
    if (date) {
      write(date, "min", field.dateMin);
      write(date, "max", field.dateMax);
      write(date, "readOnly", field.readOnly);
      half(date, "date", field);
    }
    const timeInput = time?.firstElementChild;
    if (timeInput) {
      write(timeInput, "min", field.timeMin);
      write(timeInput, "max", field.timeMax);
      write(timeInput, "readOnly", field.readOnly);
      half(timeInput, "time", field);
    }
    arrange(
      inputs,
      [date, time].filter((each) => each !== undefined),
    );
    arrange(el, [inputs], frame.anchor());
  };
};

// Tabs have no identity but their place, so each is drawn by its index.
export const Tabs: Fill = (el, key, drawing) => {
  const list = element("ui-tabs-list");
  const tabs = element("ui-tabs", { "default-value": "0" }, list);
  el.append(element("kind-internal-tabs", {}, tabs));
  const drawn: { tab: HTMLElement; button: HTMLElement; panel: HTMLElement }[] = [];
  return (state) => {
    const block = drawing.api.blockState(key, "Tabs", state) as TabsBlock;
    block.tabs.forEach((each, index) => {
      let row = drawn[index];
      if (!row) {
        const button = element("button", { type: "button" });
        row = {
          tab: element("ui-tabs-tab", { value: String(index) }, button),
          button,
          panel: element("ui-tabs-panel", { value: String(index) }),
        };
        drawn.push(row);
        list.append(row.tab);
        tabs.append(row.panel);
      }
      text(row.button, each.title);
      drawing.place(row.panel, [each.child]);
    });
    for (const row of drawn.splice(block.tabs.length)) {
      row.tab.remove();
      row.panel.remove();
    }
  };
};

export const Slider: Fill = (el, key, drawing) => {
  const frame = fieldFrame(el);
  const thumb = element("ui-slider-thumb");
  const slider = element(
    "ui-slider",
    {},
    element("ui-slider-value"),
    element("ui-slider-control", {}, element("ui-slider-track", {}, element("ui-slider-indicator"), thumb)),
  );
  const control = element("kind-internal-slider", {}, slider);
  return (state) => {
    const field = drawing.api.blockState(key, "Slider", state) as SurfaceSliderState;
    frame.update(field);
    write(slider, "min", field.min);
    write(slider, "max", field.max);
    write(slider, "step", field.step);
    write(slider, "readOnly", field.readOnly);
    write(slider, "value", field.value);
    describe(thumb, field);
    arrange(el, [control], frame.anchor());
  };
};

/** A single choice among more than 7 options, as a Select. */
export function selectChoices(field: SurfaceChoicePickerState): Element {
  const items = field.options.map((option) => {
    const indicator = element("ui-select-item-indicator");
    indicator.innerHTML = CHECK;
    return element("ui-select-item", { value: option.value }, option.label, indicator);
  });
  const select = element(
    "ui-select",
    { placeholder: "Choose one" },
    element("ui-select-trigger", {}, element("button", { type: "button" }, element("ui-select-value"))),
    element("ui-select-content", {}, ...items),
  );
  write(select, "value", field.defaultValue);
  return element("kind-internal-select", {}, select);
}
