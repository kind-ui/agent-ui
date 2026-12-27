"use client";

import {
  type ModelSelectorOptions,
  type ModelSelectorSelection,
  type ModelSelectorVirtualSection,
  modelSelectorPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { type ComponentProps, Fragment, memo, type ReactElement, type ReactNode } from "react";
import { KindCommandGroup, KindCommandSeparator } from "./internal/command.js";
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
const picker = pickerParts(parts as unknown as PickerParts, "ModelSelector", {
  trailing: (row) =>
    row.kind === "item" && !row.opens ? <ModelSelectorPin value={row.option.value} /> : null,
  virtual: ModelSelectorVirtualRows,
});

/** A model, whose `icon` is an image URL or an element such as an inline `svg`. */
export type ModelSelectorModel = Omit<NonNullable<ModelSelectorOptions["models"]>[number], "icon"> & {
  icon?: string | ReactElement;
};

export type ModelSelectorProps = Omit<
  ComponentProps<typeof parts.Root>,
  "children" | "models" | "actions" | keyof ModelSelectorSelection
> &
  ModelSelectorSelection & {
    models?: ModelSelectorModel[];
    /** Footer rows after the models, like "More models". */
    actions?: PickerFooterAction[];
    children?: ReactNode;
  };

/**
 * A button that shows the chosen model and its icon, and opens a searchable list of models grouped by provider, with
 * footer `actions`. Models can be pinned and the recent ones remembered, and `providerRail` adds a rail that narrows the
 * list by provider. Any `children` replace the trigger and the list.
 */
export function ModelSelector({ children = DEFAULT, ...props }: ModelSelectorProps) {
  return <Root {...props}>{children}</Root>;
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
export function ModelSelectorContent({ children = DEFAULT_CONTENT, ...props }: ModelSelectorContentProps) {
  return <picker.Content {...props}>{children}</picker.Content>;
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

/** UI SDK Segmented Control over every model, the pinned ones and each provider. Rendered only with `providerRail`. */
export function ModelSelectorRail(props: ModelSelectorRailProps) {
  return (
    <parts.Rail {...props}>
      {props.children ??
        (({ controller, defaultValue, orientation, disabled, "aria-label": label, items }) => (
          <SegmentedControl
            controller={controller}
            defaultValue={defaultValue}
            orientation={orientation}
            disabled={disabled}
            aria-label={label}
            data-agent-hidden=""
          >
            {items.map((item) => (
              <SegmentedControlItem
                key={item.value}
                value={item.value}
                title={item.label}
                data-picker-tab={item.kind}
              >
                <span data-picker-tab-icon="" aria-hidden="true">
                  {item.kind !== "group" ? null : typeof item.icon === "string" ? (
                    <img src={item.icon} alt="" />
                  ) : (
                    ((item.icon as ReactElement | undefined) ?? item.initial)
                  )}
                </span>
                <span data-picker-meta-label="">{item.label}</span>
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        ))}
    </parts.Rail>
  );
}

/** A row's pin, for pointers; Mod+D pins the highlighted model from the keyboard. */
export function ModelSelectorPin(props: ModelSelectorPinProps) {
  return (
    <parts.Pin {...props}>
      {props.children ??
        (({ pinned, title, pinnedLabel }) => (
          <>
            <span data-picker-pin-mark="" aria-hidden="true" title={title} />
            {pinned ? <span data-picker-meta-label="">, {pinnedLabel}</span> : null}
          </>
        ))}
    </parts.Pin>
  );
}

// A row that stays in view keeps its place and row, so a scroll renders only the rows that come in.
const VirtualRow = memo(({ row, start, position }: ModelSelectorVirtualSection["rows"][number]) => (
  <picker.RowItem row={row} index={position} style={{ top: start }} />
));

// Only the rows near view render, each placed where it sits in the whole list, which the `rows` part is as tall as.
function ModelSelectorVirtualRows() {
  return (
    <parts.Rows>
      {({ sections }) =>
        sections.map((section) => (
          <Fragment key={section.key}>
            {section.separatorStart !== undefined ? (
              <KindCommandSeparator style={{ top: section.separatorStart }} />
            ) : null}
            <KindCommandGroup aria-label={section.label}>
              {section.labelStart !== undefined ? (
                <span data-picker-virtual-label="" aria-hidden="true" style={{ top: section.labelStart }}>
                  {section.label}
                </span>
              ) : null}
              {section.rows.map((line) => (
                <VirtualRow key={line.row.option.value} {...line} />
              ))}
            </KindCommandGroup>
          </Fragment>
        ))
      }
    </parts.Rows>
  );
}

// Shared, so an update doesn't render the default parts' wrappers again.
const DEFAULT_CONTENT = (
  <>
    <ModelSelectorRail />
    <ModelSelectorList />
    <picker.Note />
  </>
);
const DEFAULT = (
  <>
    <ModelSelectorTrigger />
    <ModelSelectorContent />
  </>
);
