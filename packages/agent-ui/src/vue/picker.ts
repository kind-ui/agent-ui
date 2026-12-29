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
import { createParts } from "@ui-sdk/vue/primitive";
import { type Component, defineComponent, Fragment, h, type PropType, type SlotsType, type VNode } from "vue";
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

// `@ui-sdk/vue`'s `createParts` hands the primitive an emitter for every callback, whether or not anything listens, so
// `onAction`, whose presence offers `run`, and `onSelect`, whose presence turns rows into commands, are declared
// function props instead, which `@action` and `@select` bind.
const primitive = Object.defineProperty(
  Object.assign((options: never) => pickerPrimitive(options), pickerPrimitive, {
    options: { ...pickerPrimitive.options, onAction: "action", onSelect: "action" },
  }),
  "name",
  { value: pickerPrimitive.name },
) as typeof pickerPrimitive;

const parts = createParts(primitive, {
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

/** An item, whose `icon` is an image URL or a node such as an inline `svg`. */
export type PickerChoice = Omit<NonNullable<PickerOptions["items"]>[number], "icon" | "items"> & {
  icon?: string | VNode;
  items?: PickerChoice[];
};

/** A footer action, whose `icon` is an image URL or a node. */
export type PickerFooterAction = Omit<NonNullable<PickerOptions["actions"]>[number], "icon"> & {
  icon?: string | VNode;
};

const iconOf = (icon: unknown) =>
  typeof icon === "string" ? h("img", { src: icon, alt: "" }) : (icon as VNode | undefined);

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
 * The trigger, popover, list and rows of a picker, rendered through `parts`, for Model Selector and the other
 * components that spread `pickerBase` to share Picker's markup, each part named `<name><Part>` in Vue's tools.
 * `Default` renders the trigger, the backdrop a dialog has and the list. `icon` draws a row's icon (an image URL or a
 * node by default; `null` draws none), and `trailing` what follows its `meta` and shortcut.
 */
export function pickerParts<P extends PickerParts>(
  parts: P,
  name: string,
  {
    icon = (row: PickerRow) => iconOf(row.icon),
    trailing,
  }: {
    icon?: (row: PickerRow) => unknown;
    trailing?: (row: PickerRow) => unknown;
  } = {},
) {
  const Part = parts as unknown as Record<keyof PickerParts, Component | undefined> &
    Record<Exclude<keyof PickerParts, "Rows">, Component>;

  const Trigger = defineComponent({
    name: `${name}Trigger`,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () =>
        h(Part.Trigger, attrs, {
          ...slots,
          default:
            slots.default ??
            (({ state }: { state: PickerTriggerState }) => [
              state.icon !== undefined ? h("span", { "data-picker-icon": "" }, [iconOf(state.icon)]) : null,
              h("span", { "data-picker-text": "" }, state.text),
              h("span", { "data-picker-chevron": "" }),
            ]),
        });
    },
  });

  const List = defineComponent({
    name: `${name}List`,
    inheritAttrs: false,
    /** What sits in the list, from the rows: every page by default. */
    slots: Object as SlotsType<{
      default?: { state: PickerCommandState };
      /** Shown before the search field, on its line, like a scope chip. */
      searchStart?: Record<string, never>;
      /** Shown after the search field, on its line, like a filter button. */
      searchEnd?: Record<string, never>;
      /** Shown between the search field and the rows, like filter tabs. */
      beforeList?: Record<string, never>;
      /** Shown under the rows, like a line of key hints. */
      footer?: Record<string, never>;
    }>,
    props: {
      /** Attributes and listeners for the search field, like `onKeydown` or `aria-describedby`. Its name and placeholder stay the picker's. */
      searchProps: { type: Object as PropType<Record<string, unknown>>, default: undefined },
    },
    setup(props, { attrs, slots }) {
      return () => {
        const { default: _rows, searchStart, searchEnd, beforeList, footer, ...rest } = slots;
        return h(Part.Command, attrs, {
          ...rest,
          default: ({ state }: { state: PickerCommandState }) => {
            const virtual = !slots.default && Part.Rows ? state.virtual : undefined;
            const input = h(KindCommandInput, {
              "aria-keyshortcuts": state.keyshortcuts,
              "data-agent-hidden": "",
              ...props.searchProps,
              "aria-label": state.label,
              placeholder: state.placeholder,
            });
            return h(KindCommand, (virtual ?? state).props, () => [
              searchStart || searchEnd
                ? h("div", { "data-picker-search": "" }, [
                    searchStart ? h("div", { "data-picker-search-start": "" }, searchStart({})) : null,
                    input,
                    searchEnd ? h("div", { "data-picker-search-end": "" }, searchEnd({})) : null,
                  ])
                : input,
              state.statusText !== undefined ? h(KindCommandStatus, null, () => state.statusText) : null,
              beforeList ? h("div", { "data-picker-before-list": "" }, beforeList({})) : null,
              h(KindCommandEmpty, null, () => state.emptyText),
              h(KindCommandList, null, () =>
                virtual ? h(VirtualRows) : slots.default ? slots.default({ state }) : defaultRows(state),
              ),
              footer ? h("div", { "data-picker-footer": "" }, footer({})) : null,
            ]);
          },
        });
      };
    },
  });

  const defaultRows = ({ pages }: PickerCommandState) =>
    pages.map(({ page, sections }) =>
      h(KindCommandPage, { key: page ?? "", value: page }, () =>
        sections.map((section, index) =>
          h(SectionRows, {
            key: section.footer ? "\u0000footer" : (section.label ?? ""),
            section,
            separated: section.footer && index > 0,
          }),
        ),
      ),
    );

  const SectionRows = defineComponent({
    name: `${name}SectionRows`,
    props: {
      section: { type: Object as PropType<PickerSection>, required: true },
      /** Whether a separator comes before it, as before the footer. */
      separated: Boolean,
    },
    /** Renders each row: a `PickerRowItem` by default. */
    slots: Object as SlotsType<{ default?: { row: PickerRow } }>,
    setup(props, { slots }) {
      return () => [
        props.separated ? h(KindCommandSeparator) : null,
        h(KindCommandGroup, null, () => [
          props.section.label ? h(KindCommandGroupLabel, null, () => props.section.label) : null,
          ...props.section.rows.map((row) =>
            // Keyed by its label too: a footer row's label can hold the search.
            h(Fragment, { key: `${row.option.value}\u0000${row.option.label}` }, [
              slots.default ? slots.default({ row }) : h(RowItem, { row }),
            ]),
          ),
        ]),
      ];
    },
  });

  // Only the rows near view render, each placed where it sits in the whole list, which the `rows` part is as tall as.
  const VirtualRows = defineComponent({
    name: `${name}VirtualRows`,
    setup() {
      return () =>
        Part.Rows
          ? h(Part.Rows, null, {
              default: ({ state }: { state: { sections: PickerVirtualSection[] } }) =>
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
                        h(RowItem, {
                          key: row.option.value,
                          row,
                          index: position,
                          style: { top: `${start}px` },
                        }),
                      ),
                    ]),
                  ]),
                ),
            })
          : null;
    },
  });

  const RowItem = defineComponent({
    name: `${name}RowItem`,
    inheritAttrs: false,
    props: { row: { type: Object as PropType<PickerRow>, required: true } },
    /** The row's content: a `PickerItem` by default. */
    slots: Object as SlotsType<{ default?: Record<string, never> }>,
    setup(props, { attrs, slots }) {
      return () =>
        h(
          KindCommandItem,
          { ...attrs, ...props.row.option },
          { default: slots.default ?? (() => h(Item, { value: props.row.option.value })) },
        );
    },
  });

  const iconOfRow = (row: PickerRow) => {
    const drawn = row.icon === undefined ? null : icon(row);
    return drawn == null ? null : h(KindCommandItemIcon, null, () => drawn);
  };

  const marked = (segments: PickerItemState["description"]) =>
    segments.map((segment) => (segment.match ? h("mark", segment.text) : segment.text));

  const Item = defineComponent({
    name: `${name}Item`,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () =>
        h(Part.Item, attrs, {
          ...slots,
          default:
            slots.default ??
            (({ state: { row, description, labelSegments, shortcut } }: { state: PickerItemState }) => [
              iconOfRow(row),
              h("span", { "data-picker-item-text": "" }, [
                // Marks of our own replace Command's, which draws none when it doesn't filter.
                h(KindCommandItemText, null, () => (labelSegments ? marked(labelSegments) : row.label)),
                description.length ? h("span", { "data-picker-description": "" }, marked(description)) : null,
              ]),
              row.meta
                ? h(
                    "span",
                    { "data-picker-meta": "", "aria-hidden": row.metaLabel ? "true" : undefined },
                    row.meta,
                  )
                : null,
              row.meta && row.metaLabel ? h("span", { "data-picker-meta-label": "" }, row.metaLabel) : null,
              // The option's `aria-keyshortcuts` says it.
              shortcut
                ? h(
                    "kbd",
                    { "data-kind-kbd": "", "data-picker-shortcut": "", "aria-hidden": "true" },
                    shortcut,
                  )
                : null,
              trailing?.(row),
              h("span", { "data-picker-mark": "" }),
            ]),
        });
    },
  });

  /** A line under the list, like what a model's cost means. Rendered only with one. */
  const Note = defineComponent({
    name: `${name}Note`,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () =>
        h(Part.Note, attrs, {
          ...slots,
          default: slots.default ?? (({ state }: { state: { note: string } }) => state.note),
        });
    },
  });

  const Content = defineComponent({
    name: `${name}Content`,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () =>
        h(
          Part.Content,
          { initialFocus: PICKER_SEARCH, sideOffset: 6, align: "start", ...attrs },
          {
            default: slots.default ?? (() => [h(List), h(Note)]),
            // A sheet sits in a full-screen viewport, which renders only while the content presents as one.
            render: (scope: {
              props: Record<string, unknown>;
              state: { presentation: string };
              children: Component;
            }) => {
              const element = slots.render ? slots.render(scope) : h("div", scope.props, [h(scope.children)]);
              return [scope.state.presentation === "sheet" ? h(Part.Viewport, null, () => element) : element];
            },
          },
        );
    },
  });

  /** Dims the page beneath the list while it's a dialog. A press on it closes the list. */
  const Backdrop = defineComponent({
    name: `${name}Backdrop`,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => h(Part.Backdrop, attrs, slots);
    },
  });

  const Default = () => [h(Trigger), h(Backdrop), h(Content)];

  return {
    Trigger: Trigger as unknown as P["Trigger"],
    Backdrop: Backdrop as unknown as P["Backdrop"],
    Content: Content as unknown as P["Content"],
    List,
    SectionRows,
    RowItem,
    Item: Item as unknown as P["Item"],
    Note: Note as unknown as P["Note"],
    Default,
  };
}

const picker = pickerParts(parts, "Picker");

const PickerRoot = withMessages(parts.Root, "PickerRoot");

/**
 * A button that shows the chosen item and opens a searchable list of them, with groups, two-line rows, pages,
 * shortcuts, toggles and footer actions. With `popup="dialog"` and `@select` it's a command palette. A default slot
 * replaces the trigger and the list, so a palette opened by a shortcut can leave the trigger out.
 */
export const Picker = defineComponent({
  name: "Picker",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => h(PickerRoot, attrs, { ...slots, default: slots.default ?? picker.Default });
  },
}) as unknown as typeof parts.Root;

/** Opens the list. Shows the chosen item's icon and label, or the `label` while none is chosen, unless you pass a slot. */
export const PickerTrigger = picker.Trigger;
/** Dims the page beneath the list while `popup` is `"dialog"`. A press on it closes the list. */
export const PickerBackdrop = picker.Backdrop;
/** The popover: the search field and the list, unless you pass a slot. Focus moves to the search field. */
export const PickerContent = picker.Content;
/** UI SDK Command: the search field, the empty text, and every page of rows unless you pass a slot. */
export const PickerList = picker.List;
/** A group of rows under its label, or the footer. */
export const PickerSectionRows = picker.SectionRows;
/** A row: UI SDK's `CommandItem` with the row's props, holding its `PickerItem` unless you pass a slot. */
export const PickerRowItem = picker.RowItem;
/** A row's content: its icon, marked label, description, `meta`, shortcut, and its check or chevron. */
export const PickerItem = picker.Item;
