import {
  type ModelSelectorOptions,
  type ModelSelectorPinState,
  type ModelSelectorRailState,
  type ModelSelectorSelection,
  type ModelSelectorVirtualSection,
  modelSelectorPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/vue/segmented-control";
import { defineComponent, Fragment, h, type VNode } from "vue";
import { KindCommandGroup, KindCommandSeparator } from "./internal/command.js";
import { useMessages, withProvided } from "./internal/messages.js";
import { type PickerParts, pickerParts } from "./picker.js";

// `@ui-sdk/vue`'s `createParts` hands the primitive an emitter for every callback, whether or not anything listens, so
// `onAction`, whose presence offers `run`, is declared a function prop instead, which `@action` binds.
const primitive = Object.defineProperty(
  Object.assign((options: never) => modelSelectorPrimitive(options), modelSelectorPrimitive, {
    options: { ...modelSelectorPrimitive.options, onAction: "action" },
  }),
  "name",
  { value: modelSelectorPrimitive.name },
) as typeof modelSelectorPrimitive;

const parts = createParts(primitive, {
  root: "div",
  trigger: "button",
  content: "div",
  viewport: "div",
  command: "div",
  item: "span",
  note: "p",
  rail: "div",
  pin: "span",
  rows: "div",
});

// Only the rows near view render, each placed where it sits in the whole list, which the `rows` part is as tall as.
const VirtualRows = defineComponent({
  name: "ModelSelectorVirtualRows",
  setup() {
    return () =>
      h(parts.Rows, null, {
        default: ({ state }: { state: { sections: ModelSelectorVirtualSection[] } }) =>
          state.sections.map((section) =>
            h(Fragment, { key: section.key }, [
              section.separatorStart !== undefined
                ? h(KindCommandSeparator, { style: { top: `${section.separatorStart}px` } })
                : null,
              h(KindCommandGroup, { "aria-label": section.label }, () => [
                section.labelStart !== undefined
                  ? h(
                      "span",
                      {
                        "data-picker-virtual-label": "",
                        "aria-hidden": "true",
                        style: { top: `${section.labelStart}px` },
                      },
                      section.label,
                    )
                  : null,
                ...section.rows.map(({ row, start, position }) =>
                  h(picker.RowItem, {
                    key: row.option.value,
                    row,
                    index: position,
                    style: { top: `${start}px` },
                  }),
                ),
              ]),
            ]),
          ),
      });
  },
});

// Model Selector's state adds to Picker's, which its parts only read.
const picker = pickerParts(parts as unknown as PickerParts, "ModelSelector", {
  trailing: (row) =>
    row.kind === "item" && !row.opens ? h(ModelSelectorPin, { value: row.option.value }) : null,
  virtual: VirtualRows,
});

/** A model, whose `icon` is an image URL or a node such as an inline `svg`. */
export type ModelSelectorModel = Omit<NonNullable<ModelSelectorOptions["models"]>[number], "icon"> & {
  icon?: string | VNode;
};

/** UI SDK Segmented Control over every model, the pinned ones and each provider. Rendered only with `providerRail`. */
export const ModelSelectorRail = defineComponent({
  name: "ModelSelectorRail",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Rail, attrs, {
        ...slots,
        default:
          slots.default ??
          (({ state }: { state: ModelSelectorRailState }) =>
            h(
              SegmentedControl,
              {
                controller: state.controller,
                defaultValue: state.defaultValue,
                orientation: state.orientation,
                disabled: state.disabled,
                "aria-label": state["aria-label"],
                "data-agent-hidden": "",
              },
              () =>
                state.items.map((item) =>
                  h(
                    SegmentedControlItem,
                    { key: item.value, value: item.value, title: item.label, "data-picker-tab": item.kind },
                    () => [
                      h("span", { "data-picker-tab-icon": "", "aria-hidden": "true" }, [railIcon(item)]),
                      h("span", { "data-picker-meta-label": "" }, item.label),
                    ],
                  ),
                ),
            )),
      });
  },
}) as unknown as typeof parts.Rail;

const railIcon = ({ kind, icon, initial }: ModelSelectorRailState["items"][number]) => {
  if (kind !== "group") return null;
  if (typeof icon === "string") return h("img", { src: icon, alt: "" });
  return (icon as VNode | undefined) ?? initial;
};

/** A row's pin, for pointers; Mod+D pins the highlighted model from the keyboard. */
export const ModelSelectorPin = defineComponent({
  name: "ModelSelectorPin",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Pin, attrs, {
        ...slots,
        default:
          slots.default ??
          (({ state }: { state: ModelSelectorPinState }) => [
            h("span", { "data-picker-pin-mark": "", "aria-hidden": "true", title: state.title }),
            state.pinned ? h("span", { "data-picker-meta-label": "" }, `, ${state.pinnedLabel}`) : null,
          ]),
      });
  },
}) as unknown as typeof parts.Pin;

/**
 * A button that shows the chosen model and its icon, and opens a searchable list of models grouped by provider, with
 * footer `actions`. Models can be pinned and the recent ones remembered, and `providerRail` adds a rail that narrows the
 * list by provider. A default slot replaces the trigger and the list.
 */
type ModelSelectorRoot = InstanceType<typeof parts.Root>;
type SelectionUpdate<Value> = (value: NonNullable<Value>) => void;
type VueSelection<Selection extends ModelSelectorSelection> = Selection extends ModelSelectorSelection
  ? Selection & {
      modelValue?: Selection["value"];
      "onUpdate:modelValue"?: SelectionUpdate<Selection["value"]>;
      "onUpdate:value"?: SelectionUpdate<Selection["value"]>;
    }
  : never;
type ModelSelectorProps = Omit<ModelSelectorRoot["$props"], keyof VueSelection<ModelSelectorSelection>> &
  VueSelection<ModelSelectorSelection>;

export const ModelSelector = defineComponent({
  name: "ModelSelector",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const messages = useMessages();
    return () =>
      h(parts.Root, withProvided(attrs, messages), { ...slots, default: slots.default ?? Default });
  },
}) as unknown as new (
  props: ModelSelectorProps,
) => Omit<ModelSelectorRoot, "$props"> & {
  $props: ModelSelectorProps;
};

/** Opens the list. Shows the chosen model's icon and name, or the `label` while none is chosen, unless you pass a slot. */
export const ModelSelectorTrigger = picker.Trigger;
/** The popover: the rail, the search field and the list, unless you pass a slot. Focus moves to the search field. */
export const ModelSelectorContent = defineComponent({
  name: "ModelSelectorContent",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(picker.Content, attrs, {
        ...slots,
        default: slots.default ?? (() => [h(ModelSelectorRail), h(picker.List), h(picker.Note)]),
      });
  },
}) as unknown as typeof parts.Content;

const Default = () => [h(picker.Trigger), h(ModelSelectorContent)];
/** UI SDK Command: the search field, the empty text, and every page of rows unless you pass a slot. */
export const ModelSelectorList = picker.List;
/** A group of rows under its label, or the footer. */
export const ModelSelectorSectionRows = picker.SectionRows;
/** A row: UI SDK's `CommandItem` with the row's props, holding its `ModelSelectorItem` unless you pass a slot. */
export const ModelSelectorRowItem = picker.RowItem;
/** A row's content: the model's icon, its marked name, its description, its pin, and a check when chosen. */
export const ModelSelectorItem = picker.Item;
export const ModelSelectorNote = picker.Note;
