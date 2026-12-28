import type { MotionMode } from "@kind-ui/agent-ui/core";
import { registerShortcut } from "@ui-sdk/core/shortcuts";
import { definePicker } from "../../../../src/web/picker.js";
import { paletteHost, paletteItems, paletteRecents } from "../../shared/palette.js";
import { pickerHost, placeActions, places } from "../../shared/picker.js";

const { host, record } = pickerHost();

const page =
  ({
    motion,
    refusing = false,
    presentation,
  }: {
    motion?: MotionMode;
    refusing?: boolean;
    presentation?: "sheet";
  } = {}) =>
  (root: HTMLElement) => {
    definePicker();
    const wrapper = Object.assign(document.createElement("div"), { className: "flex flex-col gap-4 p-6" });
    const above = Object.assign(document.createElement("p"), { id: "above", textContent: "Above" });
    const row = Object.assign(document.createElement("div"), { className: "flex items-center gap-2" });
    const picker = document.createElement("kind-picker");
    picker.id = "picker";
    picker.label = "Work in";
    picker.items = places;
    picker.actions = placeActions;
    picker.canRun = true;
    picker.defaultValue = "kind-ui/agent-ui";
    if (motion) picker.motion = motion;
    if (presentation) picker.presentation = presentation;
    picker.addEventListener("pickerchange", (event) => {
      record("value")(event.detail.value, event.detail);
      if (refusing) event.preventDefault();
    });
    picker.addEventListener("pickeraction", (event) => {
      record("action")(event.detail.value, event.detail);
      if (refusing) event.preventDefault();
    });
    const beside = Object.assign(document.createElement("span"), { id: "beside", textContent: "Beside" });
    row.append(picker, beside);
    wrapper.append(above, row);
    root.append(wrapper);
    Object.assign(window, { kindHost: host });
  };

/** A picker whose items have no icons and nothing chosen. */
const plain = (root: HTMLElement) => {
  definePicker();
  const wrapper = Object.assign(document.createElement("div"), { className: "p-6" });
  const picker = document.createElement("kind-picker");
  picker.id = "picker";
  picker.label = "Branch";
  picker.items = [
    { value: "main", label: "main" },
    { value: "dev", label: "dev" },
  ];
  wrapper.append(picker);
  root.append(wrapper);
};

/** A command palette: no trigger, opened by Mod+K, focus back to the editor as it closes. */
const palette = (root: HTMLElement) => {
  definePicker();
  const { host: paletteRecord, record: recordSelect } = paletteHost();
  const wrapper = Object.assign(document.createElement("div"), { className: "p-6" });
  const editor = Object.assign(document.createElement("input"), { id: "editor" });
  editor.setAttribute("aria-label", "Editor");
  const elsewhere = Object.assign(document.createElement("button"), {
    type: "button",
    id: "elsewhere",
    textContent: "Elsewhere",
  });
  const picker = document.createElement("kind-picker");
  picker.innerHTML =
    '<kind-picker-backdrop hidden></kind-picker-backdrop><kind-picker-content hidden final-focus="#editor"></kind-picker-content>';
  picker.id = "palette";
  picker.label = "Command palette";
  picker.placeholder = "Type a command…";
  picker.popup = "dialog";
  picker.canSelect = true;
  let wrap = false;
  picker.items = paletteItems(wrap);
  picker.emptyItems = paletteRecents;
  picker.addEventListener("pickerselect", (event) => {
    recordSelect(event.detail.value, event.detail);
    if (event.detail.value === "wrap") {
      wrap = !wrap;
      picker.items = paletteItems(wrap);
    }
  });
  wrapper.append(editor, elsewhere, picker);
  root.append(wrapper);
  registerShortcut(
    "mod+k",
    () => {
      picker.open = true;
    },
    { description: "Command palette" },
  );
  Object.assign(window, { kindHost: paletteRecord });
};

export const cases = {
  palette,
  plain,
  all: page(),
  reduced: page({ motion: "reduced" }),
  refusing: page({ refusing: true }),
  sheet: page({ presentation: "sheet" }),
};
