import {
  type ModelSelectorOptions,
  type ModelSelectorPinState,
  type ModelSelectorRailState,
  type ModelSelectorSelection,
  type ModelSelectorVirtualSection,
  modelSelectorPrimitive,
} from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/solid/segmented-control";
import { For, omit, Show } from "solid-js";
import { KindCommandGroup, KindCommandSeparator } from "./internal/command.js";
import { iconElement } from "./internal/kind-class.js";
import { withMessages } from "./internal/messages.js";
import {
  type PickerContentProps,
  type PickerFooterAction,
  type PickerItemProps,
  type PickerListProps,
  type PickerParts,
  type PickerRowItemProps,
  type PickerSectionRowsProps,
  type PickerTriggerProps,
  pickerParts,
} from "./picker.js";

const parts = createParts(modelSelectorPrimitive, {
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
const Root = withMessages(parts.Root);

// Model Selector's state adds to Picker's, which its parts only read.
const picker = pickerParts(parts as unknown as PickerParts, {
  trailing: (row) => (
    <Show when={row.kind === "item" && !row.opens}>
      <ModelSelectorPin value={row.option.value} />
    </Show>
  ),
  // Above 100 models the default rows are virtualized; rows of your own render in full.
  virtual: () => <VirtualRows />,
});

/**
 * A model, whose `icon` is an image URL or a function that draws an element such as an inline `svg` (a component like
 * `ClaudeLogo` itself), called for each place the icon shows, since an element can sit in only one.
 */
export type ModelSelectorModel = Omit<NonNullable<ModelSelectorOptions["models"]>[number], "icon"> & {
  icon?: string | JSX.Element | (() => JSX.Element);
};

export type ModelSelectorProps = Omit<
  ComponentProps<typeof parts.Root>,
  "children" | "models" | "actions" | keyof ModelSelectorSelection
> &
  ModelSelectorSelection & {
    models?: ModelSelectorModel[];
    /** Footer rows after the models, like "More models". */
    actions?: PickerFooterAction[];
    children?: JSX.Element;
  };

/**
 * A button that shows the chosen model and its icon, and opens a searchable list of models grouped by provider, with
 * footer `actions`. Models can be pinned and the recent ones remembered, and `providerRail` adds a rail that narrows the
 * list by provider. Any `children` replace the trigger and the list.
 */
export function ModelSelector(props: ModelSelectorProps) {
  return (
    <Root {...omit(props, "children")}>
      {props.children ?? (
        <>
          <ModelSelectorTrigger />
          <ModelSelectorContent />
        </>
      )}
    </Root>
  );
}

export type ModelSelectorTriggerProps = PickerTriggerProps;
export type ModelSelectorContentProps = PickerContentProps;
export type ModelSelectorListProps = PickerListProps;
export type ModelSelectorSectionRowsProps = PickerSectionRowsProps;
export type ModelSelectorRowItemProps = PickerRowItemProps;
export type ModelSelectorItemProps = PickerItemProps;
export type ModelSelectorRailProps = ComponentProps<typeof parts.Rail>;
export type ModelSelectorPinProps = ComponentProps<typeof parts.Pin>;

/** Opens the list. Shows the chosen model's icon and name, or the `label` while none is chosen, unless you pass children. */
export const ModelSelectorTrigger = picker.Trigger;

/** The popover: the rail, the search field and the list, unless you pass children. Focus moves to the search field. */
export function ModelSelectorContent(props: ModelSelectorContentProps) {
  return (
    <picker.Content {...omit(props, "children")}>
      {props.children ?? (
        <>
          <ModelSelectorRail />
          <picker.List />
          <picker.Note />
        </>
      )}
    </picker.Content>
  );
}

/** UI SDK Command: the search field, the empty text, and every page of rows unless you pass children. */
export const ModelSelectorList = picker.List;
/** A group of rows under its label, or the footer. */
export const ModelSelectorSectionRows = picker.SectionRows;
/** A row: UI SDK's `CommandItem` with the row's props, holding its `ModelSelectorItem` unless you pass children. */
export const ModelSelectorRowItem = picker.RowItem;
/** A row's content: the model's icon, its marked name, its description, its pin, and a check when chosen. */
export const ModelSelectorItem = picker.Item;
export const ModelSelectorNote = picker.Note;

const railIcon = (item: ModelSelectorRailState["items"][number]) => {
  if (item.kind !== "group") return null;
  if (typeof item.icon === "string") return <img src={item.icon} alt="" />;
  return iconElement(item.icon) ?? item.initial;
};

/** UI SDK Segmented Control over every model, the pinned ones and each provider. Rendered only with `providerRail`. */
export function ModelSelectorRail(props: ModelSelectorRailProps) {
  return (
    <parts.Rail {...omit(props, "children")}>
      {props.children ??
        ((state: ModelSelectorRailState) => (
          <SegmentedControl
            controller={state.controller}
            defaultValue={state.defaultValue}
            orientation={state.orientation}
            disabled={state.disabled}
            aria-label={state["aria-label"]}
            data-agent-hidden=""
          >
            <For each={state.items} keyed={(item) => item.value}>
              {(item) => (
                <SegmentedControlItem value={item().value} title={item().label} data-picker-tab={item().kind}>
                  <span data-picker-tab-icon="" aria-hidden="true">
                    {railIcon(item())}
                  </span>
                  <span data-picker-meta-label="">{item().label}</span>
                </SegmentedControlItem>
              )}
            </For>
          </SegmentedControl>
        ))}
    </parts.Rail>
  );
}

/** A row's pin, for pointers; Mod+D pins the highlighted model from the keyboard. */
export function ModelSelectorPin(props: ModelSelectorPinProps) {
  return (
    <parts.Pin {...omit(props, "children")}>
      {props.children ??
        ((state: ModelSelectorPinState) => (
          <>
            <span data-picker-pin-mark="" aria-hidden="true" title={state.title} />
            <Show when={state.pinned}>
              <span data-picker-meta-label="">, {state.pinnedLabel}</span>
            </Show>
          </>
        ))}
    </parts.Pin>
  );
}

// Only the rows near view render, each placed where it sits in the whole list, which the `rows` part is as tall as.
function VirtualRows() {
  return (
    <parts.Rows>
      {(state: { sections: ModelSelectorVirtualSection[] }) => (
        <For each={state.sections} keyed={(section) => section.key}>
          {(section) => (
            <>
              <Show when={section().separatorStart !== undefined}>
                <KindCommandSeparator style={{ top: `${section().separatorStart}px` }} />
              </Show>
              <KindCommandGroup aria-label={section().label}>
                <Show when={section().labelStart !== undefined}>
                  <span
                    data-picker-virtual-label=""
                    aria-hidden="true"
                    style={{ top: `${section().labelStart}px` }}
                  >
                    {section().label}
                  </span>
                </Show>
                <For each={section().rows} keyed={(line) => line.row.option.value}>
                  {(line) => (
                    <picker.RowItem
                      row={line().row}
                      index={line().position}
                      style={{ top: `${line().start}px` }}
                    />
                  )}
                </For>
              </KindCommandGroup>
            </>
          )}
        </For>
      )}
    </parts.Rows>
  );
}
