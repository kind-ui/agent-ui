import { createVirtualizer, type PrimitiveContext, type VirtualItem } from "@ui-sdk/core";
import type { CommandController, CommandValueChangeDetails } from "@ui-sdk/core/command";
import { fuzzyScore, matchRanges, matchSegments } from "@ui-sdk/core/text-match";
import type { ComposedHandler } from "../composed-events.js";
import { memo } from "../memo.js";
import type { PickerBaseState, PickerCommandState, PickerItemState, PickerValue } from "./base.js";
import { type PickerRow, type PickerSection, pickerVirtualizes } from "./pages.js";

/** The section label's and footer separator's heights in picker.css, and a row's until the list reads its own. */
export const ROW_HEIGHT = 44;
const LABEL_HEIGHT = 28;
const SEPARATOR_HEIGHT = 9;
const FIRST_ROWS = 10;

/** A line of the virtual list. `position` is a row's place among the rows, which Command counts them by. */
export type VirtualEntry =
  | { kind: "label"; key: string; label: string; section: number }
  | { kind: "row"; key: string; row: PickerRow; section: number; position: number }
  | { kind: "separator"; key: string; section: number };

/** The lines in view, by the section that holds them, each with where it starts. */
export type VirtualSection = {
  key: string;
  /** Names the section's group, `undefined` for the footer. */
  label: string | undefined;
  /** Where its label starts, while it's in view. */
  labelStart: number | undefined;
  /** Where the line above the footer starts, while it's in view. */
  separatorStart: number | undefined;
  rows: { row: PickerRow; start: number; position: number }[];
};

// Command's own fuzzy score for a data command, whose keywords count a little less than its label.
const score = ({ option }: PickerRow, query: string) =>
  Math.max(
    fuzzyScore(option.label, query),
    ...(option.keywords ?? []).map((keyword) => fuzzyScore(keyword, query) * 0.95),
  );

/** A search keeps the rows it scores, best first, and the sections by their best row, as Command ranks data commands. */
export function rankedSections(sections: PickerSection[], query: string): PickerSection[] {
  if (!query) return sections;
  return sections
    .map((section) => {
      const scored = section.rows
        .map((row) => ({ row, score: score(row, query) }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score);
      return { ...section, rows: scored.map((entry) => entry.row), best: scored[0]?.score ?? 0 };
    })
    .filter((section) => section.rows.length)
    .sort((a, b) => Number(a.footer) - Number(b.footer) || b.best - a.best);
}

export function virtualEntries(sections: PickerSection[]): VirtualEntry[] {
  const entries: VirtualEntry[] = [];
  let position = 0;
  sections.forEach(({ label, footer, rows }, section) => {
    if (footer && entries.length) entries.push({ kind: "separator", key: "separator", section });
    else if (label !== undefined) entries.push({ kind: "label", key: `label:${label}`, label, section });
    for (const row of rows)
      entries.push({ kind: "row", key: row.option.value, row, section, position: position++ });
  });
  return entries;
}

export const entryHeight = (entry: VirtualEntry | undefined, rowHeight: number) =>
  entry?.kind === "label" ? LABEL_HEIGHT : entry?.kind === "separator" ? SEPARATOR_HEIGHT : rowHeight;

/**
 * The first lines, placed by their heights, until the virtualizer reads the scroller: the list then paints rows at
 * once, and `ui-command` on Web Components never finds its list empty, which it would fill with every item itself.
 */
export function firstItems(entries: VirtualEntry[], rowHeight: number): VirtualItem[] {
  let start = 0;
  return entries.slice(0, FIRST_ROWS).map((entry, index) => {
    const size = entryHeight(entry, rowHeight);
    const item = { index, key: entry.key, start, size };
    start += size;
    return item;
  });
}

export function virtualSections(entries: VirtualEntry[], items: VirtualItem[]): VirtualSection[] {
  const sections = new Map<number, VirtualSection>();
  const labels = new Map(
    entries.flatMap((entry) => (entry.kind === "label" ? [[entry.section, entry.label]] : [])),
  );
  for (const { index, start } of items) {
    const entry = entries[index];
    if (!entry) continue;
    let section = sections.get(entry.section);
    if (!section) {
      const label = labels.get(entry.section);
      section = {
        key: label ?? `section:${entry.section}`,
        label,
        labelStart: undefined,
        separatorStart: undefined,
        rows: [],
      };
      sections.set(entry.section, section);
    }
    if (entry.kind === "label") section.labelStart = start;
    else if (entry.kind === "separator") section.separatorStart = start;
    else section.rows.push({ row: entry.row, start, position: entry.position });
  }
  return [...sections.values()];
}

/** What a picker's `rows` part shows: the virtualized rows in view, by section, and the height of them all. */
export type PickerVirtualState = { sections: VirtualSection[]; size: number };

/** The virtualized list a picker adds through its config's `virtual`, so a picker without one bundles none of it. */
export type PickerVirtual = {
  /** Adds `virtual` to the command's state while the list is long and has no pages. */
  decorate: (all: PickerCommandState, state: PickerBaseState<PickerValue>) => PickerCommandState;
  /** Marks a virtualized row's label, which Command doesn't render. */
  itemState: (item: PickerItemState, state: PickerBaseState<PickerValue>) => PickerItemState;
  virtualState: (state: PickerBaseState<PickerValue>) => PickerVirtualState;
  bindRows: (el: HTMLElement) => () => void;
  /** UI SDK Command's `valuechange` on Web Components, which scrolls the highlighted row into view. */
  composedEvents: Record<string, ComposedHandler>;
};

type Store<Value extends PickerValue> = PrimitiveContext<object, PickerBaseState<Value>, string>["store"];

/**
 * Renders only the rows near view in a long list without pages, while UI SDK Command filters, ranks and highlights
 * every row from data. Pass it as a `pickerBase` config's `virtual`.
 */
export function pickerVirtual<Value extends PickerValue>(
  store: Store<Value>,
  controller: CommandController,
  listed: (state: PickerBaseState<Value>) => PickerCommandState,
  everything: (state: PickerBaseState<Value>) => PickerSection[] | undefined = () => undefined,
): PickerVirtual {
  const isLarge = memo(pickerVirtualizes);
  const isVirtual = (state: PickerBaseState<PickerValue>) => isLarge(state.items);

  const onValueChange = (value: string | null, { reason }: CommandValueChangeDetails) => {
    if (reason === "item-hover" || value === null) return;
    // Command can report the highlight before the rows ranked for the new search are listed.
    queueMicrotask(() => {
      const lines = entries();
      const index = lines.findIndex((line) => line.key === value);
      if (index < 0) return;
      // The label above a section's first row comes into view with it.
      if (lines[index - 1]?.kind === "label") virtualizer.scrollToIndex(index - 1);
      virtualizer.scrollToIndex(index);
    });
  };

  // Command filters, ranks and highlights every row while only the ones near view render. It takes the rows in the
  // list's order, not the search's, so its highlight never lands on a row from the previous search.
  const toData = (sections: PickerSection[]) =>
    sections.map(({ label, rows }) => {
      const items = rows.map(({ option: { value, label, keywords, disabled } }) => ({
        value,
        label,
        keywords,
        disabled,
      }));
      return { type: "group" as const, label: label ?? "", items };
    });
  const data = memo(toData);
  const emptyData = memo(toData);
  const decorated = memo(
    (
      all: PickerCommandState,
      query: string,
      filter: boolean,
      whole: PickerSection[] | undefined,
    ): PickerCommandState => {
      const sections = all.pages[0]?.sections ?? [];
      // While the empty search shows other rows, Command gets every row too, so the first character typed searches
      // them all rather than the rows shown before it.
      const items: { items: unknown; emptyItems: unknown } = whole
        ? { items: data(whole), emptyItems: emptyData(sections) }
        : { items: data(sections), emptyItems: undefined };
      return {
        ...all,
        virtual: {
          // The host's results stay in its order.
          pages: [{ page: undefined, sections: filter ? rankedSections(sections, query.trim()) : sections }],
          props: {
            ...all.props,
            ...items,
            onValueChange: (value: string | null, details: CommandValueChangeDetails) => {
              all.props.onValueChange(value, details);
              onValueChange(value, details);
            },
          } as PickerCommandState["props"],
        },
      };
    },
  );
  const decorate = (all: PickerCommandState, state: PickerBaseState<PickerValue>) =>
    isVirtual(state)
      ? decorated(all, state.query, state.filter, everything(state as PickerBaseState<Value>))
      : all;

  const lines = memo((sections: PickerSection[]) => virtualEntries(sections));
  const entries = () => {
    const state = store.get();
    return isVirtual(state) ? lines(decorate(listed(state), state).virtual?.pages[0]?.sections ?? []) : [];
  };
  let rowHeight = ROW_HEIGHT;
  let boundRows = 0;
  const virtualizer = createVirtualizer({
    count: () => entries().length,
    estimate: (index) => entryHeight(entries()[index], rowHeight),
    // The list's padding comes before the first row.
    scrollMargin: 4,
    key: (index) => entries()[index]?.key ?? String(index),
    // The highlighted row stays in the page, so the search field's `aria-activedescendant` names it.
    keep: () => {
      const value = controller.getValue();
      const index = entries().findIndex((line) => line.key === value);
      return index < 0 ? [] : [index];
    },
  });
  const windowState = memo((all: VirtualEntry[], items: VirtualItem[]) => {
    // Before the virtualizer publishes, and while its items are from a longer list.
    let shown = items.filter(({ index }) => index < all.length);
    if (!shown.length) shown = firstItems(all, rowHeight);
    const size = boundRows
      ? virtualizer.size()
      : all.reduce((sum, entry) => sum + entryHeight(entry, rowHeight), 0);
    return { sections: virtualSections(all, shown), size };
  });

  const marked = new WeakMap<PickerItemState, { query: string; state: PickerItemState }>();

  return {
    decorate,
    itemState: (item, state) => {
      const query = state.query.trim();
      // Command doesn't mark the virtualized rows, which it doesn't render.
      if (!query || !boundRows || !state.filter) return item;
      const last = marked.get(item);
      if (last?.query === query) return last.state;
      const { label } = item.row;
      const next = { ...item, labelSegments: matchSegments(label, matchRanges(label, query, "fuzzy")) };
      marked.set(item, { query, state: next });
      return next;
    },
    virtualState: (state) => windowState(entries(), state.virtualItems),
    bindRows: (el) => {
      const list = el.parentElement as HTMLElement;
      const row = getComputedStyle(list).getPropertyValue("--kind-picker-row-height");
      rowHeight = Number.parseFloat(row) || ROW_HEIGHT;
      const publish = () => store.set({ virtualItems: virtualizer.items() });
      const disconnect = virtualizer.connect(list);
      boundRows++;
      const stopPublishing = virtualizer.subscribe(publish);
      let shown = entries();
      const relist = store.subscribe(() => {
        if (entries() === shown) return;
        shown = entries();
        virtualizer.refresh();
        publish();
      });
      publish();
      return () => {
        boundRows--;
        relist();
        stopPublishing();
        disconnect();
      };
    },
    // On Web Components `ui-command` reports the highlight as an event.
    composedEvents: {
      valuechange: (detail, event) => {
        if ((event.target as Element).localName !== "ui-command") return;
        const { value, ...details } = detail as { value: string | null } & CommandValueChangeDetails;
        onValueChange(value, details);
      },
    },
  };
}
