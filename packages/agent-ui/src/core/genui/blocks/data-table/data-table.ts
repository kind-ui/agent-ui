import {
  announce,
  type ChangeDetails,
  cellsToText,
  createChange,
  css,
  direct,
  keepFocus,
  pageLocale,
  type SlotDefinition,
  selects,
  toLocale,
} from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { createCopy } from "../../../clipboard.js";
import { definePrimitive } from "../../../define-primitive.js";
import { createListFocus, type ListFocus } from "../../../list-focus.js";
import { localTimeZone } from "../../../reset.js";
import { dateLabel, timestamp } from "../../../time.js";
import type { bindTableWindow, TableWindow } from "./window.js";

/** How a column's values read and sort. */
export type DataTableColumnType = "text" | "number" | "date" | "link";

/** Where a column's values sit in their cells. */
export type DataTableAlign = "start" | "center" | "end";

export type DataTableColumn = {
  /** The key each row holds this column's value under. Unique among the columns. */
  key: string;
  /** The column's heading, which its sort button reads. */
  label: string;
  /**
   * `"number"` formats a number in the locale with tabular figures, `"date"` reads an ISO date or date-time as a date,
   * and `"link"` takes a URL, or `{ text, href }`, and links it when the URL is an absolute `http`, `https` or `mailto` one.
   * @default "text"
   */
  type?: DataTableColumnType;
  /** Where the values sit in their cells. Defaults to `"end"` for numbers and `"start"` for the rest. */
  align?: DataTableAlign;
  /** How a `"number"` column formats its numbers, as `Intl.NumberFormat` takes them: a currency, a percent. */
  format?: Intl.NumberFormatOptions;
};

/** A link cell's value with words of its own. */
export type DataTableLink = { text: string; href: string };

/** A cell's value. `null` and `undefined` show an empty cell, which sorts last. */
export type DataTableValue = string | number | DataTableLink | null | undefined;

/** One row: each column's value under its `key`. */
export type DataTableRow = Readonly<Record<string, DataTableValue>>;

export type DataTableSortDirection = "ascending" | "descending";

/** The column the rows sort by, by its `key`, and which way. */
export type DataTableSort = { key: string; direction: DataTableSortDirection };

/** What sorted the table: a sort button, or a call to the api or an agent. */
export type DataTableSortChangeReason = "sort-press" | "imperative";

export type DataTableOptions = {
  /** The columns, in order. The first one's cells head their rows. Defaults to none. */
  columns?: DataTableColumn[];
  /**
   * The rows, in order. Pass the whole list on each update: a row whose values didn't change keeps its cells, so
   * streaming rows in renders only the new ones. Defaults to none.
   */
  rows?: DataTableRow[];
  /** Names the table, shown above it. Without one, the table is named "Table". */
  caption?: string;
  /**
   * The column the rows sort by, or `null` for the rows' own order. Passing it controls it: change it in `onSortChange`.
   * A sort by a column that isn't there sorts nothing until the column arrives.
   */
  sort?: DataTableSort | null;
  /**
   * The sort at first, when `sort` isn't passed.
   * @default null
   */
  defaultSort?: DataTableSort | null;
  /**
   * Called when a sort button or `sortBy` changes the sort. A sort button goes ascending, then descending, then back to
   * the rows' own order.
   */
  onSortChange?: (sort: DataTableSort | null, details: ChangeDetails<DataTableSortChangeReason>) => void;
  /** A BCP 47 tag for numbers and dates. Defaults to the page's language, else English. */
  locale?: string;
  /** An IANA time zone for date-times. Defaults to the browser's, and to UTC in server markup. */
  timeZone?: string;
};

/** A column as the table shows it: its `type` and `align` filled in. */
export type DataTableColumnView = {
  key: string;
  label: string;
  type: DataTableColumnType;
  align: DataTableAlign;
};

/** A cell's words, its column's key, kind and alignment, and its link or date when it has one. */
export type DataTableCell = {
  /** The column's key. */
  key: string;
  /** What the cell shows and copies. */
  text: string;
  /** The column's `type`. */
  type: DataTableColumnType;
  /** The column's `align`. */
  align: DataTableAlign;
  /** The link's URL, when it's safe. */
  href?: string;
  /** For a `time` element: the ISO date, or the instant a date-time names, with its offset (UTC when it had none). */
  datetime?: string;
};

/** A row as the table shows it. It keeps its object while its values, the columns and the locale do. */
export type DataTableRowView = {
  /** The row's index in `rows`, which keys it however it sorts. */
  key: string;
  cells: readonly DataTableCell[];
};

type SortValue = number | string | undefined;
type Built = { row: DataTableRow; view: DataTableRowView; values: readonly SortValue[] };
type RowViews = (
  rows: DataTableRow[],
  columns: DataTableColumn[],
  locale: string,
  timeZone?: string,
) => Built[];

export type DataTableState = {
  columns: readonly DataTableColumnView[];
  /** Each column by key, so a column's parts hear only about their own column. */
  columnsByKey: Record<string, DataTableColumnView>;
  /** The rows in the order they show. */
  rows: readonly DataTableRowView[];
  window: TableWindow | null;
  rowCount: number | null;
  /** Builds the rows' cells, keeping those of rows that didn't change. */
  views: RowViews;
  /** The sort, `null` while the rows keep their own order. */
  sort: DataTableSort | null;
  /** The sorted column's direction by its key: one entry, or none. */
  sortedBy: Record<string, DataTableSortDirection>;
  caption: string;
  /** The sort button with the Tab stop. */
  focused: string | null;
  /** True for 2 s after the table is copied. */
  copied: boolean;
  /** The page's language and time zone, read once the table is in the page. */
  pageLocale: string | null;
  pageTimeZone: string | null;
};

type ColumnProps = { value: string };

export type DataTableApi = ListFocus<DataTableState, ColumnProps> & {
  /** The columns as the table shows them. */
  getColumns: () => readonly DataTableColumnView[];
  /** The sort, `null` while unsorted. */
  getSort: () => DataTableSort | null;
  /** Sorts by a column, ascending unless told otherwise. Returns whether the change was accepted. */
  sortBy: (key: string, direction?: DataTableSortDirection) => boolean;
  /** Puts the rows back in their own order. Offered while sorted. Returns whether the change was accepted. */
  readonly clearSort: (() => boolean) | undefined;
  /** Sorts by a column as its sort button does: ascending, descending, then unsorted. Called by the sort slot. */
  toggleSort: (key: string, event?: Event) => boolean;
  /** Copies the table as it shows, headings first, as tab-separated text. Resolves with whether the write went through. */
  copy: () => Promise<boolean>;
  bindBody: (el: HTMLElement) => () => void;
};

export type DataTableBodyState = { rows: readonly DataTableRowView[]; start: number | null };

export const dataTableBody = ({ rows, window }: DataTableState): DataTableBodyState =>
  window ? { rows: rows.slice(window.start, window.end), start: window.start } : { rows, start: null };

const rowHeight = 36;
// Keep every native Tab stop in the page when a table contains links.
const windowed = ({ rows, columns }: Pick<DataTableState, "rows" | "columns">) =>
  rows.length >= 100 && !columns.some((column) => column.type === "link");

const initialWindow = (count: number): TableWindow => ({
  start: 0,
  end: 16,
  before: 0,
  after: (count - 16) * rowHeight,
});

type Slot<
  Props extends object = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<DataTableState, DataTableApi, Props, Public>;

type DataTableSlots = {
  root: Slot;
  caption: Slot<BaseSlotProps, { caption: string }>;
  header: Slot;
  copy: Slot;
  table: Slot<BaseSlotProps, { columns: readonly DataTableColumnView[] }>;
  column: Slot<ColumnProps & BaseSlotProps>;
  sort: Slot<ColumnProps & BaseSlotProps, { label: string }>;
  body: Slot<BaseSlotProps, DataTableBodyState>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type DataTablePrimitive = ReturnType<
  typeof definePrimitive<DataTableOptions, DataTableState, DataTableApi, DataTableSlots>
>;

const noColumns: DataTableColumn[] = [];
const noRows: DataTableRow[] = [];
const noViews: readonly DataTableColumnView[] = [];
const noShownRows: readonly DataTableRowView[] = [];
const noSort: Record<string, DataTableSortDirection> = {};

const columnView = ({ key, label, type = "text", align }: DataTableColumn): DataTableColumnView => ({
  key,
  label,
  type,
  align: align ?? (type === "number" ? "end" : "start"),
});

// Own keys only, so a column keyed "constructor" doesn't find `Object`'s.
const own = <Value>(record: Record<string, Value>, key: string) =>
  Object.hasOwn(record, key) ? record[key] : undefined;

const isLink = (value: DataTableValue): value is DataTableLink => typeof value === "object" && value !== null;

const sameSort = (a: DataTableSort | null, b: DataTableSort | null) =>
  a === b || (a?.key === b?.key && a?.direction === b?.direction);

const sameValue = (a: DataTableValue, b: DataTableValue) =>
  isLink(a) && isLink(b) ? a.text === b.text && a.href === b.href : a === b;

const sameList = <Item>(a: readonly Item[], b: readonly Item[] | undefined) =>
  a.length === b?.length && a.every((item, index) => item === b[index]);

// Empty values sort last whichever way the column sorts.
const sortValue = (value: DataTableValue, type: DataTableColumnType): SortValue => {
  if (value === null || value === undefined || value === "") return undefined;
  if (isLink(value)) return value.text;
  if (type === "number") {
    const number = typeof value === "number" ? value : Number(value);
    return Number.isFinite(number) ? number : undefined;
  }
  if (type === "date") return typeof value === "string" ? timestamp(value) : undefined;
  return String(value);
};

const numberFormats = new Map<string, Intl.NumberFormat>();
const numberFormat = (locale: string, format: Intl.NumberFormatOptions | undefined) => {
  const key = `${locale}|${JSON.stringify(format ?? {})}`;
  let found = numberFormats.get(key);
  if (!found) {
    try {
      found = new Intl.NumberFormat(locale, format);
    } catch {
      found = new Intl.NumberFormat(locale);
    }
    numberFormats.set(key, found);
  }
  return found;
};

const OFFSET = /(?:Z|[+-]\d{2}:\d{2})$/i;
const LINKABLE = /^(?:https?:\/\/|mailto:)/i;

const wordsOf = (
  value: DataTableValue,
  column: DataTableColumn,
  locale: string,
  timeZone: string | undefined,
): Pick<DataTableCell, "text" | "href" | "datetime"> => {
  if (value === null || value === undefined) return { text: "" };
  if (column.type === "link") {
    const text = isLink(value) ? value.text : String(value);
    const href = isLink(value) ? value.href : String(value);
    // Only an absolute URL with a safe scheme: a name or a relative path would open a page on the host's own origin.
    return LINKABLE.test(href) ? { text, href } : { text };
  }
  if (isLink(value)) return { text: value.text };
  if (column.type === "number") {
    const number = sortValue(value, "number");
    if (typeof number === "number") return { text: numberFormat(locale, column.format).format(number) };
  }
  if (column.type === "date") {
    const iso = String(value);
    const text = dateLabel(iso, { locale, timeZone });
    if (!text) return { text: iso };
    return { text, datetime: iso.includes("T") && !OFFSET.test(iso) ? `${iso}Z` : iso };
  }
  return { text: String(value) };
};

/**
 * Builds each row's cells and sort values, keeping those of rows whose values didn't change, even as new objects (a
 * streamed JSON array is parsed again on every chunk), until the columns or the locale do.
 */
const createRowViews = (): RowViews => {
  let settings = "";
  let built: Built[] = [];
  return (rows, columns, locale, timeZone) => {
    // Not the labels, which no cell reads, so renaming a column keeps every row.
    const next = JSON.stringify([
      columns.map(({ key, type, align, format }) => [key, type, align, format]),
      locale,
      timeZone,
    ]);
    if (next !== settings) built = [];
    settings = next;
    if (built.length > rows.length) built.length = rows.length;
    rows.forEach((row, index) => {
      const kept = built[index];
      const same = (key: string) => kept !== undefined && sameValue(own(kept.row, key), own(row, key));
      if (kept && (kept.row === row || columns.every(({ key }) => same(key)))) {
        kept.row = row;
        return;
      }
      built[index] = {
        row,
        view: {
          key: String(index),
          // A changed row keeps the cells whose values held, so only the changed ones draw again.
          cells: columns.map((column, at) => {
            const cell = kept?.view.cells[at];
            if (cell && same(column.key)) return cell;
            const { key, type, align } = columnView(column);
            return { key, type, align, ...wordsOf(own(row, key), column, locale, timeZone) };
          }),
        },
        values: columns.map((column) => sortValue(own(row, column.key), column.type ?? "text")),
      };
    });
    return built;
  };
};

const collators = new Map<string, Intl.Collator>();
const collator = (locale: string) => {
  let found = collators.get(locale);
  if (!found) {
    found = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
    collators.set(locale, found);
  }
  return found;
};

// Rows that tie keep their own order.
const ordered = (built: Built[], column: number, direction: DataTableSortDirection, locale: string) => {
  const sign = direction === "ascending" ? 1 : -1;
  const { compare } = collator(locale);
  return built
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const x = a.entry.values[column];
      const y = b.entry.values[column];
      if (x === undefined || y === undefined) {
        return x === y ? a.index - b.index : x === undefined ? 1 : -1;
      }
      const order = typeof x === "number" && typeof y === "number" ? x - y : compare(String(x), String(y));
      return order * sign || a.index - b.index;
    })
    .map(({ entry }) => entry.view);
};

type Shown = Pick<DataTableState, "columns" | "columnsByKey" | "rows" | "sortedBy">;

/** The columns, rows and sort as they show, keeping each object from `previous` that didn't change. */
const show = (
  options: DataTableOptions,
  {
    views,
    sort,
    pageLocale,
    pageTimeZone,
    ...previous
  }: Partial<Shown> & Pick<DataTableState, "views" | "sort" | "pageLocale" | "pageTimeZone">,
): Shown => {
  const locale = toLocale(options.locale ?? pageLocale ?? "en") ?? "en";
  const source = options.columns ?? noColumns;
  const built = views(options.rows ?? noRows, source, locale, options.timeZone ?? pageTimeZone ?? undefined);
  const byKey = previous.columnsByKey ?? {};
  const fresh = source.map((column) => {
    const view = columnView(column);
    const kept = own(byKey, view.key);
    return kept && kept.label === view.label && kept.type === view.type && kept.align === view.align
      ? kept
      : view;
  });
  const columns = sameList(fresh, previous.columns) ? (previous.columns ?? noViews) : fresh;
  const index = sort ? columns.findIndex((column) => column.key === sort.key) : -1;
  const sorted =
    sort && index >= 0 ? ordered(built, index, sort.direction, locale) : built.map(({ view }) => view);
  const sortedBy = sort && index >= 0 ? { [sort.key]: sort.direction } : noSort;
  const before = previous.sortedBy ?? noSort;
  return {
    columns,
    columnsByKey:
      columns === previous.columns
        ? byKey
        : Object.fromEntries(columns.map((column) => [column.key, column])),
    rows: sameList(sorted, previous.rows) ? (previous.rows ?? noShownRows) : sorted,
    sortedBy:
      Object.keys(before).length === Object.keys(sortedBy).length &&
      Object.entries(sortedBy).every(([key, direction]) => before[key] === direction)
        ? before
        : sortedBy,
  };
};

/** The parts around the rows read neither the rows nor the headers' sort and Tab stop. */
const outsideRows = selects<DataTableState, DataTableApi, BaseSlotProps>({
  rows: [],
  window: [],
  rowCount: [],
  sort: [],
  sortedBy: [],
  focused: [],
});

/** A column's parts hear about their own column and sort, and the Tab stop moving to or from them. */
const ownColumn = selects<DataTableState, DataTableApi, ColumnProps>({
  columnsByKey: ({ key }) => [key],
  sortedBy: ({ key }) => [key],
  focused: ({ key }) => [key, null],
  columns: [],
  rows: [],
  window: [],
  rowCount: [],
  sort: [],
  caption: [],
  copied: [],
});

const nextDirection = (current: DataTableSortDirection | undefined): DataTableSortDirection | null =>
  current === undefined ? "ascending" : current === "ascending" ? "descending" : null;

export const dataTablePrimitive: DataTablePrimitive = definePrimitive<
  DataTableOptions,
  DataTableState,
  DataTableApi,
  DataTableSlots
>({
  name: "kind-data-table",
  options: {
    columns: "value",
    rows: "value",
    caption: "string",
    sort: "value",
    defaultSort: "value",
    onSortChange: "callback",
    locale: "string",
    timeZone: "string",
  },
  state: (options) => {
    const base = {
      views: createRowViews(),
      sort: options.sort ?? options.defaultSort ?? null,
      pageLocale: null,
      pageTimeZone: null,
    };
    const shown = show(options, base);
    const window = windowed(shown) ? initialWindow(shown.rows.length) : null;
    return {
      ...base,
      ...shown,
      window,
      rowCount: window ? shown.rows.length + 1 : null,
      caption: options.caption ?? "",
      focused: null,
      copied: false,
    };
  },
  // Columns, rows and a controlled sort reach state in `api`, since a synced key that changes renders every React part:
  // a streamed row should render only the body, and an owner's equal sort as a new object nothing.
  sync: (options) => ({ caption: options.caption ?? "" }),
  controlled: ["sort"],
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    const copy = createCopy(context);
    let body: HTMLElement | undefined;
    let viewport: HTMLElement | null | undefined;
    let windowing: ReturnType<typeof bindTableWindow> | undefined;
    let loading = false;
    let loadFailed = false;
    const publish = (next: TableWindow) => {
      const current = store.get().window;
      if (
        !current ||
        current.start !== next.start ||
        current.end !== next.end ||
        current.before !== next.before ||
        current.after !== next.after
      )
        store.set({ window: next });
    };
    const connect = () => {
      if (!store.get().window) {
        windowing?.destroy();
        windowing = undefined;
      } else if (body && viewport && !windowing && !loading) {
        loading = true;
        void import("./window.js").then(
          ({ bindTableWindow }) => {
            loading = false;
            if (body && viewport && store.get().window)
              windowing = bindTableWindow(body, viewport, rowHeight, () => store.get().rows, publish);
          },
          (error) => {
            loading = false;
            loadFailed = true;
            console.error("Data Table could not load row windowing", error);
            store.set({ window: null, rowCount: null });
          },
        );
      }
    };

    const refresh = (options: DataTableOptions, sort = store.get().sort) => {
      const state = store.get();
      const next = show(options, { ...state, sort });
      if (next.sortedBy !== state.sortedBy && body) {
        const root = body.getRootNode();
        const active = root instanceof ShadowRoot ? root.activeElement : body.ownerDocument.activeElement;
        if (active instanceof HTMLElement && body.contains(active))
          keepFocus(() => (active.isConnected ? active : undefined));
      }
      const window = !loadFailed && windowed(next) ? (state.window ?? initialWindow(next.rows.length)) : null;
      store.set({
        ...(next.columns === state.columns ? {} : { columns: next.columns, columnsByKey: next.columnsByKey }),
        ...(next.rows === state.rows ? {} : { rows: next.rows }),
        ...(window === state.window ? {} : { window }),
        rowCount: window ? next.rows.length + 1 : null,
        ...(next.sortedBy === state.sortedBy ? {} : { sortedBy: next.sortedBy }),
      });
      if (window !== state.window) connect();
      if (next.rows !== state.rows)
        windowing?.update(next.rows.length === state.rows.length || next.sortedBy !== state.sortedBy);
    };
    context.onOptions((options) => {
      const { sort: current } = store.get();
      if (options.sort === undefined || sameSort(options.sort, current)) refresh(options);
      else store.set({ sort: options.sort });
    });
    let { sort, sortedBy, pageLocale: locale, pageTimeZone: timeZone } = store.get();
    store.subscribe(() => {
      const state = store.get();
      // Announced as the rows move, so a sort by a column that hasn't arrived yet waits for it.
      if (state.sortedBy !== sortedBy) {
        sortedBy = state.sortedBy;
        const [key, direction] = Object.entries(sortedBy)[0] ?? [];
        const label = key && own(state.columnsByKey, key)?.label;
        announce(label ? `Sorted by ${label}, ${direction}` : "Unsorted", { priority: "polite" });
      }
      if (sameSort(state.sort, sort) && state.pageLocale === locale && state.pageTimeZone === timeZone)
        return;
      ({ sort, pageLocale: locale, pageTimeZone: timeZone } = state);
      refresh(context.options());
    });

    const setSort = (next: DataTableSort | null, reason: DataTableSortChangeReason, event?: Event) =>
      !sameSort(next, store.get().sort) && change("sort", next, event ? { reason, event } : { reason });

    return {
      ...createListFocus<DataTableState, ColumnProps>(context, {
        slot: "sort",
        orientation: () => "horizontal",
      }),
      getColumns: () => store.get().columns,
      bindBody(el) {
        body = el;
        viewport = el.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
        connect();
        return () => {
          windowing?.destroy();
          windowing = body = viewport = undefined;
        };
      },
      getSort: () => store.get().sort,
      sortBy: (key, direction = "ascending") =>
        (direction === "ascending" || direction === "descending") &&
        setSort({ key, direction }, "imperative"),
      get clearSort() {
        return store.get().sort ? () => setSort(null, "imperative") : undefined;
      },
      toggleSort: (key, event) => {
        const { sort: current } = store.get();
        const direction = nextDirection(current?.key === key ? current.direction : undefined);
        return setSort(direction ? { key, direction } : null, "sort-press", event);
      },
      copy: () => {
        const { columns, rows } = store.get();
        const lines = [
          columns.map((column) => column.label),
          ...rows.map((row) => row.cells.map((cell) => cell.text)),
        ];
        return copy(cellsToText(lines));
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      selects: outsideRows,
      attrs: (state, part) => ({
        "aria-labelledby": state.caption ? `${part.id}-caption` : undefined,
        "aria-label": state.caption ? undefined : "Table",
        "data-caption": state.caption ? "" : undefined,
      }),
      bind: (el, { store }) => {
        store.set({ pageLocale: pageLocale(el) ?? null, pageTimeZone: localTimeZone() ?? null });
      },
    }),
    // Above the scroll area rather than a `caption` inside it, so a wide table's name stays in view.
    caption: slot<BaseSlotProps, { caption: string }>({
      selects: outsideRows,
      present: (state) => state.caption !== "",
      state: ({ caption }) => ({ caption }),
      attrs: (_, part) => ({ id: `${part.id}-caption` }),
    }),
    header: slot({ selects: outsideRows }),
    copy: slot({
      role: "button",
      focus: "native",
      selects: outsideRows,
      press: ({ api }) => void api.copy(),
      attrs: (state) => ({
        type: "button",
        "data-kind-icon-button": "",
        "data-kind-size": "sm",
        "aria-label": "Copy table",
        "data-copied": state.copied ? "" : undefined,
      }),
    }),
    table: slot<BaseSlotProps, { columns: readonly DataTableColumnView[] }>({
      selects: selects<DataTableState, DataTableApi, BaseSlotProps>({
        rows: [],
        window: [],
        sort: [],
        sortedBy: [],
        focused: [],
      }),
      direct: direct(["aria-rowcount"]),
      state: ({ columns }) => ({ columns }),
      attrs: (state, part) => ({
        "aria-labelledby": state.caption ? `${part.id}-caption` : undefined,
        "aria-rowcount": state.rowCount?.toString(),
        style: css({ "--kind-markdown-table-columns": String(state.columns.length) }),
      }),
    }),
    column: slot<ColumnProps>({
      props: { value: "string" },
      selects: ownColumn,
      attrs: (state, { key }) => {
        const column = own(state.columnsByKey, key);
        return {
          scope: "col",
          "aria-sort": own(state.sortedBy, key),
          "data-type": column?.type,
          "data-align": column?.align,
        };
      },
    }),
    sort: slot<ColumnProps, { label: string }>({
      props: { value: "string" },
      selects: ownColumn,
      role: "button",
      focus: "roving",
      press: ({ api, key }, event) => void api.toggleSort(key, event),
      state: (state, { key }) => ({ label: own(state.columnsByKey, key)?.label ?? "" }),
      attrs: (state, part) => ({
        type: "button",
        tabindex: part.api.roving.tabIndex(state, part),
        "data-direction": own(state.sortedBy, part.key),
      }),
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.roving.keydown(event as KeyboardEvent, el);
        },
      },
      bind: (el, part) => {
        const unbindFocus = part.api.roving.bind(el, part);
        const unbindRecovery = part.api.recovery.bind(el, part);
        return () => {
          unbindFocus();
          unbindRecovery();
        };
      },
    }),
    body: slot<BaseSlotProps, DataTableBodyState>({
      selects: selects<DataTableState, DataTableApi, BaseSlotProps>({
        rowCount: [],
        sort: [],
        sortedBy: [],
        focused: [],
        copied: [],
      }),
      state: dataTableBody,
      attrs: ({ window }) =>
        window
          ? {
              "data-windowed": "",
              style: css({
                "--kind-table-before": `${window.before}px`,
                "--kind-table-after": `${window.after}px`,
              }),
            }
          : {},
      bind: (el, { api }) => api.bindBody(el),
    }),
  }),
  agent: {
    actions: ["sortBy", "clearSort", "copy"],
    items: (api: DataTableApi) =>
      api.getColumns().map((column) => ({ value: column.key, label: column.label })),
    closed: true,
  },
});
