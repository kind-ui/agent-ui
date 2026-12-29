import type { PickerAction, PickerItem } from "../../types/index.js";

/** What a row is: one of the `items`, one of the footer `actions`, or the way back from a page. */
export type PickerRowKind = "item" | "action" | "back";

/** The props a row hands UI SDK's `CommandItem`: pass every key to it. */
export type PickerOption = {
  /** The row's key in the list, unique across items, actions and pages. */
  value: string;
  /** What the search matches. */
  label: string;
  /** More words the search matches: the item's `keywords` and its description. */
  keywords: string[] | undefined;
  /** Whether it can't be chosen. Arrow keys skip it. */
  disabled: boolean;
  /** The page choosing it opens, for an item with `items`. */
  page: string | undefined;
  /** Whether it's the chosen item while the picker shows a check, or whether its toggle is on. */
  "aria-checked": "true" | "false" | undefined;
  /** Committed choice in multiple mode, distinct from Command's highlighted option. */
  "aria-description"?: string;
  /** Its `shortcut` for assistive technology, once the platform is known. */
  "aria-keyshortcuts": string | undefined;
};

/** A row of the list, with what it shows and the props its `CommandItem` takes. */
export type PickerRow = {
  /** Whether it's an item, an action or the way back. */
  kind: PickerRowKind;
  /** The item's `value` or the action's `id`; for the way back, the page's item. */
  value: string;
  /** Its first line, which the search marks. */
  label: string;
  /** Its second line. */
  description: string | undefined;
  /** Its trailing text. */
  meta: string | undefined;
  /** What screen readers hear in place of `meta`: render `meta` hidden from them and this visually hidden after it. */
  metaLabel: string | undefined;
  /** Passed through untouched, for the render layer to draw. */
  icon: unknown;
  /** Whether choosing it opens a page. */
  opens: boolean;
  /** Its keyboard shortcut, in UI SDK's syntax. */
  shortcut: string | undefined;
  /** Whether its toggle is on, for a row that has one. */
  checked: boolean | undefined;
  /** Whether choosing it closes the list, when the row says. */
  closeOnSelect: boolean | undefined;
  option: PickerOption;
};

/** A run of rows under one label: a `group` of items, or the footer, which has none. */
export type PickerSection = {
  /** The `group` it holds, which names it. */
  label: string | undefined;
  /** Whether it's the footer: the actions, or the way back. */
  footer: boolean;
  rows: PickerRow[];
};

/** A page of the list: the first, then one per item with `items`, named by that item's row key. */
export type PickerPage = { page: string | undefined; sections: PickerSection[] };

// Items, actions and the way back share UI SDK Command's values, so each kind gets its own prefix.
export const itemKey = (value: string) => `i:${value}`;
const actionKey = (id: string) => `a:${id}`;
const backKey = (page: string) => `b:${page}`;

/** The item a row key or page names. */
export const keyValue = (key: string) => key.slice(2);

/** Which kind of row a key names. */
export const keyKind = (key: string): PickerRowKind =>
  key.startsWith("a:") ? "action" : key.startsWith("b:") ? "back" : "item";

const option = (value: string, label: string, rest: Partial<PickerOption> = {}): PickerOption => ({
  value,
  label,
  keywords: undefined,
  disabled: false,
  page: undefined,
  "aria-checked": undefined,
  "aria-keyshortcuts": undefined,
  ...rest,
});

export type SelectionDescriptions = { selected: string; notSelected: string };

export const defaultSelectionDescriptions: SelectionDescriptions = {
  selected: "Selected",
  notSelected: "Not selected",
};

type RowOptions = {
  chosen: string | string[] | null;
  check: boolean;
  keyshortcuts: ((keys: string) => string) | undefined;
  descriptions: SelectionDescriptions;
};

const ariaChecked = (on: boolean) => (on ? "true" : "false");

const itemRow = (
  item: PickerItem<unknown>,
  { chosen, check, keyshortcuts, descriptions }: RowOptions,
): PickerRow => {
  const opens = item.items !== undefined;
  const keywords = [...(item.keywords ?? []), ...(item.description ? [item.description] : [])];
  return {
    kind: "item",
    value: item.value,
    label: item.label,
    description: item.description,
    meta: item.meta,
    metaLabel: item.meta === undefined ? undefined : item.metaLabel,
    icon: item.icon,
    opens,
    shortcut: item.shortcut,
    checked: opens ? undefined : item.checked,
    closeOnSelect: item.closeOnSelect,
    option: option(itemKey(item.value), item.label, {
      keywords: keywords.length ? keywords : undefined,
      disabled: item.disabled ?? false,
      page: opens ? itemKey(item.value) : undefined,
      ...(check &&
        !opens &&
        Array.isArray(chosen) && {
          "aria-description": chosen.includes(item.value) ? descriptions.selected : descriptions.notSelected,
        }),
      "aria-checked": opens
        ? undefined
        : item.checked !== undefined
          ? ariaChecked(item.checked)
          : check && !Array.isArray(chosen)
            ? ariaChecked(item.value === chosen)
            : undefined,
      "aria-keyshortcuts": item.shortcut && keyshortcuts ? keyshortcuts(item.shortcut) : undefined,
    }),
  };
};

const actionRow = (action: PickerAction<unknown>, { keyshortcuts }: RowOptions): PickerRow => ({
  kind: "action",
  value: action.id,
  label: action.label,
  description: action.description,
  meta: undefined,
  metaLabel: undefined,
  icon: action.icon,
  opens: false,
  shortcut: action.shortcut,
  checked: undefined,
  closeOnSelect: action.closeOnSelect,
  option: option(actionKey(action.id), action.label, {
    disabled: action.disabled ?? false,
    keywords: action.description ? [action.description] : undefined,
    "aria-keyshortcuts": action.shortcut && keyshortcuts ? keyshortcuts(action.shortcut) : undefined,
  }),
});

const backRow = (page: string, label: string): PickerRow => ({
  kind: "back",
  value: keyValue(page),
  label,
  description: undefined,
  meta: undefined,
  metaLabel: undefined,
  icon: undefined,
  opens: false,
  shortcut: undefined,
  checked: undefined,
  closeOnSelect: undefined,
  option: option(backKey(page), label),
});

/**
 * The list as pages of sections: each page's items under their `group`s in the order groups first appear, then a
 * footer, which holds the `actions` on the first page and the way back on the others. The `chosen` item is
 * `aria-checked` while `check` is on, and an item with `checked` always is. With `keyshortcuts`, a row's `shortcut`
 * becomes its `aria-keyshortcuts`.
 */
export function pickerPages(
  items: PickerItem<unknown>[],
  actions: PickerAction<unknown>[],
  {
    chosen,
    check,
    backLabel,
    descriptions = defaultSelectionDescriptions,
    keyshortcuts,
  }: {
    chosen: string | string[] | null;
    check: boolean;
    backLabel: string;
    descriptions?: SelectionDescriptions | undefined;
    keyshortcuts?: ((keys: string) => string) | undefined;
  },
): PickerPage[] {
  const rowOptions: RowOptions = { chosen, check, keyshortcuts, descriptions };
  const pages: PickerPage[] = [];
  const visit = (level: PickerItem<unknown>[], page: string | undefined) => {
    const sections: PickerSection[] = [];
    const groups = new Map<string | undefined, PickerSection>();
    for (const item of level) {
      let section = groups.get(item.group);
      if (!section) {
        section = { label: item.group, footer: false, rows: [] };
        groups.set(item.group, section);
        sections.push(section);
      }
      section.rows.push(itemRow(item, rowOptions));
    }
    const footer =
      page === undefined
        ? actions.map((action) => actionRow(action, rowOptions))
        : [backRow(page, backLabel)];
    if (footer.length) sections.push({ label: undefined, footer: true, rows: footer });
    pages.push({ page, sections });
    for (const item of level) if (item.items) visit(item.items, itemKey(item.value));
  };
  visit(items, undefined);
  return pages;
}

/** Every item that can be chosen, through every page. */
export const pickerLeaves = (items: PickerItem<unknown>[]): PickerItem<unknown>[] =>
  items.flatMap((item) => (item.items ? pickerLeaves(item.items) : [item]));

/** Above this many rows in a list without pages, only the rows near view render. */
export const VIRTUAL_THRESHOLD = 100;

/** Whether a list renders only the rows near view: it's long and has no pages. */
export const pickerVirtualizes = (items: PickerItem<unknown>[]): boolean =>
  !items.some((item) => item.items) && pickerLeaves(items).length > VIRTUAL_THRESHOLD;
