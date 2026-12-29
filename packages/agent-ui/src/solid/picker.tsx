import {
  PICKER_SEARCH,
  type PickerCommandState,
  type PickerItemState,
  type PickerOptions,
  type PickerRow,
  type PickerSection,
  type PickerTriggerState,
  type PickerVirtualSection,
  pickerPrimitive,
} from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, omit, Show } from "solid-js";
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
import { iconElement } from "./internal/kind-class.js";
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

/**
 * An item, whose `icon` is an image URL, an element such as an inline `svg`, or a function returning one, which draws a
 * new copy wherever the icon shows: the chosen item's shows in the trigger and in its row.
 */
export type PickerChoice = Omit<NonNullable<PickerOptions["items"]>[number], "icon" | "items"> & {
  icon?: string | JSX.Element | (() => JSX.Element);
  items?: PickerChoice[];
};

/** A footer action, whose `icon` is an image URL, an element, or a function returning one. */
export type PickerFooterAction = Omit<NonNullable<PickerOptions["actions"]>[number], "icon"> & {
  icon?: string | JSX.Element | (() => JSX.Element);
};

const iconOf = (icon: unknown) => (typeof icon === "string" ? <img src={icon} alt="" /> : iconElement(icon));

export type PickerProps = Omit<ComponentProps<typeof parts.Root>, "children" | "items" | "actions"> & {
  items?: PickerChoice[];
  actions?: PickerFooterAction[];
  children?: JSX.Element;
};

export type PickerTriggerProps = ComponentProps<typeof parts.Trigger>;
export type PickerContentProps = ComponentProps<typeof parts.Content>;
export type PickerListProps = Omit<ComponentProps<typeof parts.Command>, "children"> & {
  /** What sits in the list, from the rows: every page by default. */
  children?: (state: PickerCommandState) => JSX.Element;
  /** Props for the search field, like `onKeyDown` or `aria-describedby`. Its name and placeholder stay the picker's. */
  searchProps?: Omit<ComponentProps<typeof KindCommandInput>, "aria-label" | "placeholder"> | undefined;
  /** Shown before the search field, on its line, like a scope chip. */
  searchStart?: JSX.Element;
  /** Shown after the search field, on its line, like a filter button. */
  searchEnd?: JSX.Element;
  /** Shown between the search field and the rows, like filter tabs. */
  beforeList?: JSX.Element;
  /** Shown under the rows, like a line of key hints. */
  footer?: JSX.Element;
};
export type PickerSectionRowsProps = {
  section: PickerSection;
  /** Whether a separator comes before it, as before the footer. */
  separated?: boolean;
  /** Renders each row: a `PickerRowItem` by default. */
  children?: (row: PickerRow) => JSX.Element;
};
export type PickerRowItemProps = Omit<ComponentProps<typeof KindCommandItem>, keyof PickerRow["option"]> & {
  row: PickerRow;
  /** The row's content: a `PickerItem` by default. */
  children?: JSX.Element;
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

type Render = (props: Record<string, unknown>, state: { presentation?: string }) => JSX.Element;

/**
 * The trigger, popover, list and rows of a picker, rendered through `parts`, for Model Selector and the other
 * components that spread `pickerBase` to share Picker's markup. `Default` is the trigger, the backdrop a dialog has and
 * the list. `icon` draws a row's icon (an image URL or an element by default; `null` draws none), and `trailing` what
 * follows its `meta` and shortcut.
 */
export function pickerParts(
  parts: PickerParts,
  draw: {
    icon?: (row: PickerRow) => JSX.Element;
    trailing?: (row: PickerRow) => JSX.Element;
  } = {},
) {
  const icon = draw.icon ?? ((row: PickerRow) => iconOf(row.icon));

  const triggerContent = (state: PickerTriggerState) => (
    <>
      <Show when={state.icon !== undefined}>
        <span data-picker-icon="">{iconOf(state.icon)}</span>
      </Show>
      <span data-picker-text="">{state.text}</span>
      <span data-picker-chevron="" />
    </>
  );

  function Trigger(props: PickerTriggerProps) {
    return <parts.Trigger {...omit(props, "children")}>{props.children ?? triggerContent}</parts.Trigger>;
  }

  function Content(props: PickerContentProps) {
    const render = (content: Record<string, unknown>, state: { presentation?: string }) => {
      const element = () => {
        const own = props.render as Render | undefined;
        return own ? own(content, state) : <div {...content} />;
      };
      // A sheet sits in a full-screen viewport, which renders only while the content presents as one.
      return (
        <Show when={state.presentation === "sheet"} fallback={element()}>
          <parts.Viewport>{element()}</parts.Viewport>
        </Show>
      );
    };
    return (
      <parts.Content
        initialFocus={PICKER_SEARCH}
        sideOffset={6}
        align="start"
        {...omit(props, "children", "render")}
        render={render as PickerContentProps["render"]}
      >
        {props.children ?? (
          <>
            <List />
            <Note />
          </>
        )}
      </parts.Content>
    );
  }

  function List(props: PickerListProps) {
    return (
      <parts.Command
        {...omit(props, "children", "searchProps", "searchStart", "searchEnd", "beforeList", "footer")}
      >
        {(state: PickerCommandState) => {
          const virtual = () => (!props.children && parts.Rows ? state.virtual : undefined);
          const input = () => (
            <KindCommandInput
              aria-keyshortcuts={state.keyshortcuts}
              data-agent-hidden=""
              {...props.searchProps}
              aria-label={state.label}
              placeholder={state.placeholder}
            />
          );
          return (
            <KindCommand {...(virtual() ?? state).props}>
              <Show when={props.searchStart != null || props.searchEnd != null} fallback={input()}>
                <div data-picker-search="">
                  <Show when={props.searchStart != null}>
                    <div data-picker-search-start="">{props.searchStart}</div>
                  </Show>
                  {input()}
                  <Show when={props.searchEnd != null}>
                    <div data-picker-search-end="">{props.searchEnd}</div>
                  </Show>
                </div>
              </Show>
              <Show when={state.statusText !== undefined}>
                <KindCommandStatus>{state.statusText}</KindCommandStatus>
              </Show>
              <Show when={props.beforeList != null}>
                <div data-picker-before-list="">{props.beforeList}</div>
              </Show>
              <KindCommandEmpty>{state.emptyText}</KindCommandEmpty>
              <KindCommandList>
                <Show when={virtual()} fallback={(props.children ?? defaultRows)(state)}>
                  <VirtualRows />
                </Show>
              </KindCommandList>
              <Show when={props.footer != null}>
                <div data-picker-footer="">{props.footer}</div>
              </Show>
            </KindCommand>
          );
        }}
      </parts.Command>
    );
  }

  const defaultRows = (state: PickerCommandState) => (
    <For each={state.pages} keyed={(page) => page.page ?? ""}>
      {(page) => (
        <KindCommandPage value={page().page}>
          <For
            each={page().sections}
            keyed={(section) => (section.footer ? "\u0000footer" : (section.label ?? ""))}
          >
            {(section, index) => (
              <SectionRows section={section()} separated={section().footer && index() > 0} />
            )}
          </For>
        </KindCommandPage>
      )}
    </For>
  );

  function SectionRows(props: PickerSectionRowsProps) {
    return (
      <>
        <Show when={props.separated}>
          <KindCommandSeparator />
        </Show>
        <KindCommandGroup>
          <Show when={props.section.label}>
            <KindCommandGroupLabel>{props.section.label}</KindCommandGroupLabel>
          </Show>
          {/* Keyed by its label too: Command filters a row by the label it mounted with, and a footer row's label can
              hold the search. */}
          <For each={props.section.rows} keyed={(row) => `${row.option.value}\u0000${row.option.label}`}>
            {(row) => (props.children ? props.children(row()) : <RowItem row={row()} />)}
          </For>
        </KindCommandGroup>
      </>
    );
  }

  function RowItem(props: PickerRowItemProps) {
    return (
      <KindCommandItem {...omit(props, "row", "children")} {...props.row.option}>
        {props.children ?? <Item value={props.row.option.value} />}
      </KindCommandItem>
    );
  }

  const itemContent = (state: PickerItemState) => (
    <>
      {iconOfRow(state.row)}
      <span data-picker-item-text="">
        <KindCommandItemText>
          {/* A function child replaces Command's own marks, which it draws none of when it doesn't filter. */}
          {state.labelSegments ? () => marked(state.labelSegments ?? []) : state.row.label}
        </KindCommandItemText>
        <Show when={state.description.length}>
          <span data-picker-description="">{marked(state.description)}</span>
        </Show>
      </span>
      <Show when={state.row.meta}>
        <span data-picker-meta="" aria-hidden={state.row.metaLabel ? "true" : undefined}>
          {state.row.meta}
        </span>
        <Show when={state.row.metaLabel}>
          <span data-picker-meta-label="">{state.row.metaLabel}</span>
        </Show>
      </Show>
      <Show when={state.shortcut}>
        {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: a kbd isn't focusable; the option's `aria-keyshortcuts` says the keys. */}
        <kbd data-kind-kbd="" data-picker-shortcut="" aria-hidden="true">
          {state.shortcut}
        </kbd>
      </Show>
      {draw.trailing?.(state.row)}
      <span data-picker-mark="" />
    </>
  );

  function Item(props: PickerItemProps) {
    return <parts.Item {...omit(props, "children")}>{props.children ?? itemContent}</parts.Item>;
  }

  /** A line under the list, like what a model's cost means. Rendered only with one. */
  function Note(props: ComponentProps<typeof parts.Note>) {
    return (
      <parts.Note {...omit(props, "children")}>
        {props.children ?? ((state: { note: string }) => state.note)}
      </parts.Note>
    );
  }

  const marked = (segments: PickerItemState["description"]) => (
    <For each={segments} keyed={false}>
      {(segment) => (
        <Show when={segment().match} fallback={segment().text}>
          <mark>{segment().text}</mark>
        </Show>
      )}
    </For>
  );

  const iconOfRow = (row: PickerRow) => {
    const drawn = row.icon === undefined ? null : icon(row);
    return drawn == null ? null : <KindCommandItemIcon>{drawn}</KindCommandItemIcon>;
  };

  // Only the rows near view render, each placed where it sits in the whole list, which the `rows` part is as tall as.
  function VirtualRows() {
    const Rows = parts.Rows;
    if (!Rows) return null;
    return (
      <Rows>
        {(state: { sections: PickerVirtualSection[] }) => (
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
                      <RowItem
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
      </Rows>
    );
  }

  /** Dims the page beneath the list while it's a dialog. A press on it closes the list. */
  function Backdrop(props: PickerBackdropProps) {
    return <parts.Backdrop {...props} />;
  }

  const Default = () => (
    <>
      <Trigger />
      <Backdrop />
      <Content />
    </>
  );

  return { Trigger, Backdrop, Content, List, SectionRows, RowItem, Item, Note, Default };
}

const picker = pickerParts(parts);

const PickerRoot = withMessages(parts.Root);

/**
 * A button that shows the chosen item and opens a searchable list of them, with groups, two-line rows, pages,
 * shortcuts, toggles and footer actions. With `popup="dialog"` and `onSelect` it's a command palette. Any `children`
 * replace the trigger and the list, so a palette opened by a shortcut can leave the trigger out.
 */
export function Picker(props: PickerProps) {
  return <PickerRoot {...omit(props, "children")}>{props.children ?? <picker.Default />}</PickerRoot>;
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
