import type { SlotDefinition } from "@ui-sdk/core";
import type { MenuData } from "@ui-sdk/core/menu";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { createCopy } from "../clipboard.js";
import { hearComposed } from "../composed-events.js";
import { definePrimitive } from "../define-primitive.js";
import {
  type MenuBaseApi,
  type MenuBaseOptions,
  type MenuBaseState,
  type MenuPartState,
  type MenuTriggerState,
  menuBase,
} from "../menu-base.js";
import { type LabelOptions, type Translate, translatorFor } from "../messages.js";
import { type MarkdownTableCustomFormat, type MarkdownTableFormat, tableCopy } from "./formats.js";
import { MARKDOWN_TABLE_MESSAGES, type MarkdownTableMessages } from "./messages.js";

export type MarkdownTableOptions = LabelOptions<MarkdownTableMessages> & {
  /** The table's Markdown, which "Copy as Markdown" writes. Defaults to one made from its cells' text. */
  markdown?: string;
  /** Rows the formats menu adds after Markdown, CSV and HTML, each writing the table in a format of yours. */
  formats?: readonly MarkdownTableCustomFormat[];
};

export type MarkdownTableState = MenuBaseState & {
  copied: boolean;
  /** Reads the table's words, from `labels`, `messages` and the English defaults. */
  t: Translate<MarkdownTableMessages>;
  /** The formats menu's rows, in the table's words. */
  formats: MarkdownTableFormatRow[];
};

export type MarkdownTableFormatRow = { value: MarkdownTableFormat | (string & {}); label: string };

export type MarkdownTableApi = {
  /**
   * Copies the table: as tab-separated text, a row per line, or in a `format`. `"html"` pastes as a table in a
   * document and as markup in an editor. Resolves with whether the copy went through.
   */
  copy: (format?: MarkdownTableFormat | (string & {})) => Promise<boolean>;
  /** The formats menu's rows, built in and the host's. */
  getFormats: () => MarkdownTableFormatRow[];
  /** The formats menu, built on `menuBase`. */
  formatsMenu: MenuBaseApi;
};

/** The formats menu's rows, in English. A table's own rows, in its words, are its `formats-content` part's `rows`. */
export const MARKDOWN_TABLE_FORMATS: { value: MarkdownTableFormat; label: string }[] = [
  { value: "markdown", label: MARKDOWN_TABLE_MESSAGES.defaults.copyAsMarkdown as string },
  { value: "csv", label: MARKDOWN_TABLE_MESSAGES.defaults.copyAsCsv as string },
  { value: "html", label: MARKDOWN_TABLE_MESSAGES.defaults.copyAsHtml as string },
];

const FORMAT_KEYS = { markdown: "copyAsMarkdown", csv: "copyAsCsv", html: "copyAsHtml" } as const;

const NO_FORMATS: readonly MarkdownTableCustomFormat[] = [];
// One array per translator and host formats, so rows keep their identity while the words do.
const formatRows = new WeakMap<
  Translate<MarkdownTableMessages>,
  WeakMap<readonly MarkdownTableCustomFormat[], MarkdownTableFormatRow[]>
>();
const rowsOf = (t: Translate<MarkdownTableMessages>, formats = NO_FORMATS) => {
  let byFormats = formatRows.get(t);
  if (!byFormats) {
    byFormats = new WeakMap();
    formatRows.set(t, byFormats);
  }
  let rows = byFormats.get(formats);
  if (!rows) {
    const own = new Map(formats.map(({ value, label }) => [value, label]));
    rows = [
      ...MARKDOWN_TABLE_FORMATS.map(({ value }) => ({
        value,
        label: own.get(value) ?? t(FORMAT_KEYS[value]),
      })),
      ...formats.filter(({ value }) => !(value in FORMAT_KEYS)).map(({ value, label }) => ({ value, label })),
    ];
    byFormats.set(formats, rows);
  }
  return rows;
};

type TableMenuOptions = MarkdownTableOptions & MenuBaseOptions;
const menuOptions = (options: MarkdownTableOptions): TableMenuOptions => ({
  ...options,
  label: translatorFor(MARKDOWN_TABLE_MESSAGES, options)("copyAs"),
});
const words = (options: MarkdownTableOptions) => {
  const t = translatorFor(MARKDOWN_TABLE_MESSAGES, options);
  return { t, formats: rowsOf(t, options.formats) };
};

type MarkdownTableSlot<Public extends object = Record<never, never>> = SlotDefinition<
  MarkdownTableState,
  MarkdownTableApi,
  BaseSlotProps,
  Public
>;

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type MarkdownTablePrimitive = ReturnType<
  typeof definePrimitive<
    MarkdownTableOptions,
    MarkdownTableState,
    MarkdownTableApi,
    Record<"root" | "header" | "copy" | "table", MarkdownTableSlot> & {
      "formats-content": MarkdownTableSlot<{ rows: MarkdownTableFormatRow[] }>;
      formats: MarkdownTableSlot<MenuPartState>;
      "formats-trigger": MarkdownTableSlot<MenuTriggerState>;
    }
  >
>;

const isFormat = (format: unknown) => MARKDOWN_TABLE_FORMATS.some(({ value }) => value === format);
const formatOf = (
  format: string | undefined,
  formats = NO_FORMATS,
): MarkdownTableFormat | MarkdownTableCustomFormat | undefined | null => {
  if (format === undefined) return undefined;
  return (
    formats.find(({ value }) => value === format) ??
    (isFormat(format) ? (format as MarkdownTableFormat) : null)
  );
};

const copies = new WeakMap<object, MarkdownTableApi["copy"]>();

const menu = menuBase<TableMenuOptions>({
  kind: "markdown-table-formats",
  label: MARKDOWN_TABLE_MESSAGES.defaults.copyAs as string,
  toData: (options) => rowsOf(translatorFor(MARKDOWN_TABLE_MESSAGES, options), options.formats) as MenuData,
  sharedTrigger: "icon-button",
  onAction: (format, _run, context) => void copies.get(context)?.(format),
});

export const markdownTablePrimitive: MarkdownTablePrimitive = definePrimitive({
  name: "kind-markdown-table",
  options: { markdown: "value", formats: "value", messages: "value", labels: "value" },
  state: (options): MarkdownTableState => ({
    ...menu.state(menuOptions(options)),
    copied: false,
    ...words(options),
  }),
  sync: (options) => ({ ...menu.sync(menuOptions(options)), ...words(options) }),
  api: (context): MarkdownTableApi => {
    const write = createCopy(context, "copied", (word) => context.store.get().t(word));
    const copy: MarkdownTableApi["copy"] = async (format) => {
      const table = context.element("table") as HTMLTableElement | undefined;
      const { markdown, formats } = context.options();
      const chosen = formatOf(format, formats);
      if (!table || chosen === null) return false;
      const { text, html } = tableCopy(table, chosen, markdown);
      return write(text, html);
    };
    copies.set(context, copy);
    return { copy, getFormats: () => context.store.get().formats, formatsMenu: menu.api(context) };
  },
  slots: (slot) => ({
    root: slot({ role: "group", attrs: (state) => ({ "data-menu-open": state.open ? "" : undefined }) }),
    header: slot({}),
    copy: slot({
      role: "button",
      focus: "native",
      press: ({ api }) => void api.copy(),
      attrs: (state) => ({
        type: "button",
        "data-kind-icon-button": "",
        "data-kind-size": "sm",
        "aria-label": state.t("copyTable"),
        "data-copied": state.copied ? "" : undefined,
      }),
    }),
    // Holds UI SDK Menu, whose choices reach `menuBase` (web: through `hearComposed`).
    formats: slot<BaseSlotProps, MenuPartState>({
      state: (state, { api }) => api.formatsMenu.partState.menu(state),
      attrs: (state) => ({ "data-menu-part": "root", "data-motion": state.motion }),
      bind: (el, { api }) => hearComposed(el, api.formatsMenu.composedEvents),
    }),
    "formats-trigger": slot<BaseSlotProps, MenuTriggerState>({
      state: (state, { api }) => api.formatsMenu.partState.trigger(state),
      attrs: () => ({ "data-menu-part": "trigger" }),
    }),
    "formats-content": slot<BaseSlotProps, { rows: MarkdownTableFormatRow[] }>({
      state: (state) => ({ rows: state.formats }),
      attrs: (state) => ({ "data-menu-part": "content", "data-motion": state.motion }),
    }),
    table: slot({}),
  }),
  agent: { actions: ["copy"], items: (api: MarkdownTableApi) => api.getFormats(), closed: true },
});
