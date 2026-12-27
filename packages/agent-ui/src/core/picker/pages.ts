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
  /** Whether it's the chosen item, while the picker shows a check. */
  "aria-checked": "true" | "false" | undefined;
  /** Committed choice in multiple mode, distinct from Command's highlighted option. */
  "aria-description"?: string;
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
  ...rest,
});

export type SelectionDescriptions = { selected: string; notSelected: string };

export const defaultSelectionDescriptions: SelectionDescriptions = {
  selected: "Selected",
  notSelected: "Not selected",
};

const itemRow = (
  item: PickerItem<unknown>,
  chosen: string | string[] | null,
  check: boolean,
  descriptions: SelectionDescriptions,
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
    option: option(itemKey(item.value), item.label, {
      keywords: keywords.length ? keywords : undefined,
      disabled: item.disabled ?? false,
      page: opens ? itemKey(item.value) : undefined,
      ...(check &&
        !opens &&
        (Array.isArray(chosen)
          ? {
              "aria-description": chosen.includes(item.value)
                ? descriptions.selected
                : descriptions.notSelected,
            }
          : { "aria-checked": item.value === chosen ? "true" : "false" })),
    }),
  };
};

const actionRow = (action: PickerAction<unknown>): PickerRow => ({
  kind: "action",
  value: action.id,
  label: action.label,
  description: action.description,
  meta: undefined,
  metaLabel: undefined,
  icon: action.icon,
  opens: false,
  option: option(actionKey(action.id), action.label, {
    keywords: action.description ? [action.description] : undefined,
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
  option: option(backKey(page), label),
});

/**
 * The list as pages of sections: each page's items under their `group`s in the order groups first appear, then a
 * footer, which holds the `actions` on the first page and the way back on the others. The `chosen` item is
 * `aria-checked` while `check` is on.
 */
export function pickerPages(
  items: PickerItem<unknown>[],
  actions: PickerAction<unknown>[],
  {
    chosen,
    check,
    backLabel,
    descriptions = defaultSelectionDescriptions,
  }: {
    chosen: string | string[] | null;
    check: boolean;
    backLabel: string;
    descriptions?: SelectionDescriptions | undefined;
  },
): PickerPage[] {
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
      section.rows.push(itemRow(item, chosen, check, descriptions));
    }
    const footer = page === undefined ? actions.map(actionRow) : [backRow(page, backLabel)];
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
