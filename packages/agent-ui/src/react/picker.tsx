"use client";

import {
  PICKER_SEARCH,
  type PickerCommandState,
  type PickerItemState,
  type PickerOptions,
  type PickerRow,
  type PickerSection,
  type PickerVirtualSection,
  pickerPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, renderElement } from "@ui-sdk/react/primitive";
import { type ComponentProps, Fragment, memo, type ReactElement, type ReactNode } from "react";
import {
  KindCommand,
  KindCommandEmpty,
  KindCommandGroup,
  KindCommandGroupLabel,
  KindCommandInput,
  KindCommandItem,
  KindCommandItemIcon,
  KindCommandItemText,
  KindCommandList,
  KindCommandPage,
  KindCommandSeparator,
  KindCommandStatus,
} from "./internal/command.js";
import { withMessages } from "./internal/messages.js";

const parts = createParts(pickerPrimitive, {
  root: "div",
  trigger: "button",
  backdrop: "div",
  content: "div",
  viewport: "div",
  command: "div",
  item: "span",
  note: "p",
  rows: "div",
});

/** An item, whose `icon` is an image URL or an element such as an inline `svg`. */
export type PickerChoice = Omit<NonNullable<PickerOptions["items"]>[number], "icon" | "items"> & {
  icon?: string | ReactElement;
  items?: PickerChoice[];
};

/** A footer action, whose `icon` is an image URL or an element. */
export type PickerFooterAction = Omit<NonNullable<PickerOptions["actions"]>[number], "icon"> & {
  icon?: string | ReactElement;
};

const iconOf = (icon: unknown) =>
  typeof icon === "string" ? <img src={icon} alt="" /> : (icon as ReactElement | undefined);

export type PickerProps = Omit<ComponentProps<typeof parts.Root>, "children" | "items" | "actions"> & {
  items?: PickerChoice[];
  actions?: PickerFooterAction[];
  children?: ReactNode;
};

export type PickerTriggerProps = ComponentProps<typeof parts.Trigger>;
export type PickerContentProps = ComponentProps<typeof parts.Content>;
export type PickerListProps = Omit<ComponentProps<typeof parts.Command>, "children"> & {
  /** What sits in the list, from the rows: every page by default. */
  children?: (state: PickerCommandState) => ReactNode;
  /** Props for the search field, like `onKeyDown` or `aria-describedby`. Its name and placeholder stay the picker's. */
  searchProps?: Omit<ComponentProps<typeof KindCommandInput>, "aria-label" | "placeholder"> | undefined;
  /** Shown before the search field, on its line, like a scope chip. */
  searchStart?: ReactNode;
  /** Shown after the search field, on its line, like a filter button. */
  searchEnd?: ReactNode;
  /** Shown between the search field and the rows, like filter tabs. */
  beforeList?: ReactNode;
  /** Shown under the rows, like a line of key hints. */
  footer?: ReactNode;
};
export type PickerSectionRowsProps = {
  section: PickerSection;
  /** Whether a separator comes before it, as before the footer. */
  separated?: boolean;
  /** Renders each row: a `PickerRowItem` by default. */
  children?: (row: PickerRow) => ReactNode;
};
export type PickerRowItemProps = Omit<ComponentProps<typeof KindCommandItem>, keyof PickerRow["option"]> & {
  row: PickerRow;
  /** The row's content: a `PickerItem` by default. */
  children?: ReactNode;
};
export type PickerItemProps = ComponentProps<typeof parts.Item>;
export type PickerBackdropProps = ComponentProps<typeof parts.Backdrop>;

/**
 * The parts a picker renders through: Picker's, or those of a component that spreads `pickerBase`. With `Rows`, a
 * long list renders only the rows near view.
 */
export type PickerParts = Pick<
  typeof parts,
  "Trigger" | "Backdrop" | "Content" | "Viewport" | "Command" | "Item" | "Note"
> &
  Partial<Pick<typeof parts, "Rows">>;
const DEFAULT_PICKER_PARTS_ICON = (row: PickerRow) => iconOf(row.icon);

/**
 * The trigger, popover, list and rows of a picker, rendered through `parts`, for Model Selector and the other
 * components that spread `pickerBase` to share Picker's markup, each part named `<name><Part>` in React's tools.
 * `Default` is the trigger, the backdrop a dialog has and the list. `icon` draws a row's icon (an image URL or an
 * element by default; `null` draws none), and `trailing` what follows its `meta` and shortcut.
 */
export function pickerParts(
  parts: PickerParts,
  name: string,
  {
    icon = DEFAULT_PICKER_PARTS_ICON,
    trailing,
  }: {
    icon?: (row: PickerRow) => ReactNode;
    trailing?: (row: PickerRow) => ReactNode;
  } = {},
) {
  const DEFAULT_TRIGGER_CHILDREN: PickerTriggerProps["children"] = ({ text, icon }) => (
    <>
      {icon !== undefined ? <span data-picker-icon="">{iconOf(icon)}</span> : null}
      <span data-picker-text="">{text}</span>
      <span data-picker-chevron="" />
    </>
  );

  function Trigger({ children = DEFAULT_TRIGGER_CHILDREN, ...props }: PickerTriggerProps) {
    return <parts.Trigger {...props}>{children}</parts.Trigger>;
  }

  /** Dims the page beneath the list while it's a dialog. A press on it closes the list. */
  function Backdrop(props: PickerBackdropProps) {
    return <parts.Backdrop {...props} />;
  }

  function Content({ children = DEFAULT_LIST, render, ...props }: PickerContentProps) {
    return (
      <parts.Content
        initialFocus={PICKER_SEARCH}
        sideOffset={6}
        align="start"
        {...props}
        // A sheet sits in a full-screen viewport, which renders only while the content presents as one.
        render={(content, state) => {
          const element = renderElement("div", content, render, state);
          return state.presentation === "sheet" ? <parts.Viewport>{element}</parts.Viewport> : element;
        }}
      >
        {children}
      </parts.Content>
    );
  }

  function List({
    children = DEFAULT_ROWS,
    searchProps,
    searchStart,
    searchEnd,
    beforeList,
    footer,
    ...props
  }: PickerListProps) {
    return (
      <parts.Command {...props}>
        {(state) => {
          const virtual = children === DEFAULT_ROWS && parts.Rows ? state.virtual : undefined;
          const input = (
            <KindCommandInput
              aria-keyshortcuts={state.keyshortcuts}
              data-agent-hidden=""
              {...searchProps}
              aria-label={state.label}
              placeholder={state.placeholder}
            />
          );
          return (
            <KindCommand {...(virtual ?? state).props}>
              {searchStart != null || searchEnd != null ? (
                <div data-picker-search="">
                  {searchStart != null ? <div data-picker-search-start="">{searchStart}</div> : null}
                  {input}
                  {searchEnd != null ? <div data-picker-search-end="">{searchEnd}</div> : null}
                </div>
              ) : (
                input
              )}
              {state.statusText !== undefined ? (
                <KindCommandStatus>{state.statusText}</KindCommandStatus>
              ) : null}
              {beforeList != null ? <div data-picker-before-list="">{beforeList}</div> : null}
              <KindCommandEmpty>{state.emptyText}</KindCommandEmpty>
              <KindCommandList>{virtual ? <VirtualRows /> : children(state)}</KindCommandList>
              {footer != null ? <div data-picker-footer="">{footer}</div> : null}
            </KindCommand>
          );
        }}
      </parts.Command>
    );
  }

  const DEFAULT_ROWS = ({ pages }: PickerCommandState) =>
    pages.map(({ page, sections }) => (
      <KindCommandPage key={page ?? ""} {...(page !== undefined ? { value: page } : {})}>
        {sections.map((section, index) => (
          <SectionRows
            key={section.footer ? "\u0000footer" : (section.label ?? "")}
            section={section}
            separated={section.footer && index > 0}
          />
        ))}
      </KindCommandPage>
    ));
  const DEFAULT_SECTION_ROWS_CHILDREN: NonNullable<PickerSectionRowsProps["children"]> = (row) => (
    <RowItem row={row} />
  );

  function SectionRows({
    section,
    separated = false,
    children = DEFAULT_SECTION_ROWS_CHILDREN,
  }: PickerSectionRowsProps) {
    return (
      <>
        {separated ? <KindCommandSeparator /> : null}
        <KindCommandGroup>
          {section.label ? <KindCommandGroupLabel>{section.label}</KindCommandGroupLabel> : null}
          {section.rows.map((row) => (
            // Keyed by its label too: React Command filters a row by the label it mounted with, and a footer row's
            // label can hold the search.
            <Fragment key={`${row.option.value}\u0000${row.option.label}`}>{children(row)}</Fragment>
          ))}
        </KindCommandGroup>
      </>
    );
  }

  // A row that stays in view keeps its place and row, so a scroll renders only the rows that come in.
  const VirtualRow = memo(({ row, start, position }: PickerVirtualSection["rows"][number]) => (
    <RowItem row={row} index={position} style={{ top: start }} />
  ));

  // Only the rows near view render, each placed where it sits in the whole list, which the `rows` part is as tall as.
  function VirtualRows() {
    const Rows = parts.Rows;
    if (!Rows) return null;
    return (
      <Rows>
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
      </Rows>
    );
  }

  function RowItem({ row, children, ...props }: PickerRowItemProps) {
    const { keywords, page, ...option } = { ...props, ...row.option };
    return (
      <KindCommandItem
        {...option}
        {...(keywords ? { keywords } : {})}
        {...(page !== undefined ? { page } : {})}
      >
        {children ?? <Item value={option.value} />}
      </KindCommandItem>
    );
  }
  const DEFAULT_ITEM_CHILDREN: PickerItemProps["children"] = ({
    row,
    description,
    labelSegments,
    shortcut,
  }) => (
    <>
      {iconOfRow(row)}
      <span data-picker-item-text="">
        {/* A function child replaces Command's own marks, which it draws none of when it doesn't filter. */}
        <KindCommandItemText>{labelSegments ? () => marked(labelSegments) : row.label}</KindCommandItemText>
        {description.length ? <span data-picker-description="">{marked(description)}</span> : null}
      </span>
      {row.meta ? (
        <span data-picker-meta="" aria-hidden={row.metaLabel ? "true" : undefined}>
          {row.meta}
        </span>
      ) : null}
      {row.meta && row.metaLabel ? <span data-picker-meta-label="">{row.metaLabel}</span> : null}
      {shortcut ? (
        // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a kbd isn't focusable; the option's `aria-keyshortcuts` says the keys.
        <kbd data-kind-kbd="" data-picker-shortcut="" aria-hidden="true">
          {shortcut}
        </kbd>
      ) : null}
      {trailing?.(row)}
      <span data-picker-mark="" />
    </>
  );

  function Item({ children = DEFAULT_ITEM_CHILDREN, ...props }: PickerItemProps) {
    return <parts.Item {...props}>{children}</parts.Item>;
  }

  const iconOfRow = (row: PickerRow) => {
    const drawn = row.icon === undefined ? null : icon(row);
    return drawn == null ? null : <KindCommandItemIcon>{drawn}</KindCommandItemIcon>;
  };

  const marked = (segments: PickerItemState["description"]) =>
    segments.map((segment, index) =>
      segment.match ? <mark key={index}>{segment.text}</mark> : segment.text,
    );
  const DEFAULT_NOTE_CHILDREN: ComponentProps<typeof parts.Note>["children"] = ({ note }) => note;

  /** A line under the list, like what a model's cost means. Rendered only with one. */
  function Note({ children = DEFAULT_NOTE_CHILDREN, ...props }: ComponentProps<typeof parts.Note>) {
    return <parts.Note {...props}>{children}</parts.Note>;
  }

  // Shared, so an update doesn't render the default parts' wrappers again.
  const DEFAULT_LIST = (
    <>
      <List />
      <Note />
    </>
  );
  const Default = (
    <>
      <Trigger />
      <Backdrop />
      <Content />
    </>
  );

  const named = { Trigger, Backdrop, Content, List, SectionRows, RowItem, Item, Note };
  for (const [part, component] of Object.entries(named))
    (component as { displayName?: string }).displayName = `${name}${part}`;
  return { ...named, Default };
}

const picker = pickerParts(parts, "Picker");

const PickerRoot = withMessages(parts.Root);

/**
 * A button that shows the chosen item and opens a searchable list of them, with groups, two-line rows, pages,
 * shortcuts, toggles and footer actions. With `popup="dialog"` and `onSelect` it's a command palette. Any `children`
 * replace the trigger and the list, so a palette opened by a shortcut can leave the trigger out.
 */
export function Picker({ children = picker.Default, ...props }: PickerProps) {
  return <PickerRoot {...props}>{children}</PickerRoot>;
}

/** Opens the list. Shows the chosen item's icon and label, or the `label` while none is chosen, unless you pass children. */
export const PickerTrigger = picker.Trigger;
/** Dims the page beneath the list while `popup` is `"dialog"`. A press on it closes the list. */
export const PickerBackdrop = picker.Backdrop;
/** The popover: the search field and the list, unless you pass children. Focus moves to the search field. */
export const PickerContent = picker.Content;
/** UI SDK Command: the search field, the empty text, and every page of rows unless you pass children. */
export const PickerList = picker.List;
/** A group of rows under its label, or the footer. */
export const PickerSectionRows = picker.SectionRows;
/** A row: UI SDK's `CommandItem` with the row's props, holding its `PickerItem` unless you pass children. */
export const PickerRowItem = picker.RowItem;
/** A row's content: its icon, marked label, description, `meta`, shortcut, and its check or chevron. */
export const PickerItem = picker.Item;
