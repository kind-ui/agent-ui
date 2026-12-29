import { type PickerRow, pickerPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { getContext, type Snippet, setContext } from "svelte";
import { withMessages } from "../internal/messages.js";

export const parts = withMessages(
  createParts(pickerPrimitive, {
    root: "div",
    trigger: "button",
    backdrop: "div",
    content: "div",
    viewport: "div",
    command: "div",
    item: "span",
    note: "p",
    rows: "div",
  }),
);

/**
 * The parts a picker renders through: Picker's, or those of a component that spreads `pickerBase`. With `Rows`, a
 * long list renders only the rows near view.
 */
export type PickerParts = Pick<
  typeof parts,
  "Trigger" | "Backdrop" | "Content" | "Viewport" | "Command" | "Item" | "Note"
> &
  Partial<Pick<typeof parts, "Rows">>;

/**
 * How a picker draws its parts, which its root hands the parts inside it. `icon` draws a row's icon (an image URL
 * or a snippet by default; `null` draws none), and `trailing` what follows its `meta` and shortcut.
 */
export type PickerConfig = {
  parts: PickerParts;
  icon?: Snippet<[PickerRow]> | null;
  trailing?: Snippet<[PickerRow]>;
};

const key = Symbol("kind-picker");

/** Lets the Picker parts inside render through `config.parts`, for components that spread `pickerBase`. */
export const setPickerConfig = (config: PickerConfig) => setContext(key, config);
export const pickerConfig = () => getContext<PickerConfig>(key);
