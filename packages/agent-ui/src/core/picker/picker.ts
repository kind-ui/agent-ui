import type { PickerItem } from "../../types/index.js";
import { definePrimitive } from "../define-primitive.js";
import { type LabelOptions, translatorFor } from "../messages.js";
import {
  type PickerBaseApi,
  type PickerBaseOptions,
  type PickerBaseSlots,
  type PickerBaseState,
  type PickerSearchOptions,
  type PickerSelectOptions,
  pickerBase,
} from "./base.js";
import { PICKER_MESSAGES, type PickerMessages } from "./messages.js";

export type PickerOptions = LabelOptions<PickerMessages> &
  PickerBaseOptions &
  PickerSearchOptions &
  PickerSelectOptions & {
    /**
     * The rows to choose from, grouped by their `group` in the order groups first appear. An item with `items` opens a
     * page of them. Every `value` is unique across all pages. The primitive passes each `icon` through untouched.
     * Above 100 rows without pages, only the rows near view render, once their code loads.
     * @default []
     */
    items?: PickerItem<unknown>[];
    /** The rows shown while the search is empty, like recent commands, in place of `items`. */
    emptyItems?: PickerItem<unknown>[];
    /**
     * `"dialog"` opens the list in a modal dialog over the page, as a command palette does, a sheet on small touch
     * screens. Read as the picker mounts.
     * @default "popover"
     */
    popup?: "popover" | "dialog";
  };

export type PickerState = PickerBaseState;
export type PickerApi = PickerBaseApi;
type PickerSlots = PickerBaseSlots<PickerState, PickerApi>;

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type PickerPrimitive = ReturnType<
  typeof definePrimitive<PickerOptions, PickerState, PickerApi, PickerSlots>
>;

const noItems: PickerItem<unknown>[] = [];

const base = pickerBase<PickerOptions>({
  kind: "picker",
  label: "Choose",
  messages: (options) => translatorFor(PICKER_MESSAGES, options),
  sharedTrigger: true,
  search: true,
  select: "option",
  popup: (options) => options.popup,
  // Long lists are rare in a picker, so their rows load the first time one is.
  loadVirtual: () => import("./virtual.js").then((module) => module.pickerVirtual),
  toItems: (options) => options.items ?? noItems,
  emptyItems: (options) => options.emptyItems,
});

/**
 * A button whose popover, or dialog, holds a searchable list of rows: groups, pages, two-line rows, trailing text,
 * shortcuts, toggles and footer actions. With `onSelect` a row runs a command rather than becoming the value, and with
 * `filter: false` the host searches.
 */
export const pickerPrimitive: PickerPrimitive = definePrimitive<
  PickerOptions,
  PickerState,
  PickerApi,
  PickerSlots
>({
  name: "kind-picker",
  options: {
    ...base.options,
    items: "value",
    emptyItems: "value",
    popup: "string",
    query: "string",
    defaultQuery: "string",
    onQueryChange: "callback",
    filter: "boolean",
    status: "string",
    loadingText: "string",
    errorText: "string",
    onSelect: "callback",
    messages: "value",
    labels: "value",
  },
  state: base.state,
  sync: base.sync,
  controlled: [...base.controlled, "query"],
  api: base.api,
  slots: (slot) => base.slots(slot),
  agent: { ...base.agent, actions: [...base.agent.actions, "select"] },
});
