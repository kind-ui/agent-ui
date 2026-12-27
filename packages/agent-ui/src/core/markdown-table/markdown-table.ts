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
import { type MarkdownTableFormat, tableCopy } from "./formats.js";
import { MARKDOWN_TABLE_MESSAGES, type MarkdownTableMessages } from "./messages.js";

export type MarkdownTableOptions = LabelOptions<MarkdownTableMessages> & {
  /** The table's Markdown, which "Copy as Markdown" writes. Defaults to one made from its cells' text. */
  markdown?: string;
};

export type MarkdownTableState = MenuBaseState & {
  copied: boolean;
  /** Reads the table's words, from `labels`, `messages` and the English defaults. */
  t: Translate<MarkdownTableMessages>;
  /** The formats menu's rows, in the table's words. */
  formats: MarkdownTableFormatRow[];
};

export type MarkdownTableFormatRow = { value: MarkdownTableFormat; label: string };

export type MarkdownTableApi = {
  /**
   * Copies the table: as tab-separated text, a row per line, or in a `format`. `"html"` pastes as a table in a
   * document and as markup in an editor. Resolves with whether the copy went through.
   */
  copy: (format?: MarkdownTableFormat) => Promise<boolean>;
  /** The formats menu, built on `menuBase`. */
  formatsMenu: MenuBaseApi;
};

/** The formats menu's rows, in English. A table's own rows, in its words, are its `formats-content` part's `rows`. */
export const MARKDOWN_TABLE_FORMATS: MarkdownTableFormatRow[] = [
  { value: "markdown", label: MARKDOWN_TABLE_MESSAGES.defaults.copyAsMarkdown as string },
  { value: "csv", label: MARKDOWN_TABLE_MESSAGES.defaults.copyAsCsv as string },
  { value: "html", label: MARKDOWN_TABLE_MESSAGES.defaults.copyAsHtml as string },
];

const FORMAT_KEYS = { markdown: "copyAsMarkdown", csv: "copyAsCsv", html: "copyAsHtml" } as const;

// One array per translator, so rows keep their identity while the words do.
const formatRows = new WeakMap<Translate<MarkdownTableMessages>, MarkdownTableFormatRow[]>();
const rowsOf = (t: Translate<MarkdownTableMessages>) => {
  let rows = formatRows.get(t);
  if (!rows) {
    rows = MARKDOWN_TABLE_FORMATS.map(({ value }) => ({ value, label: t(FORMAT_KEYS[value]) }));
    formatRows.set(t, rows);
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
  return { t, formats: rowsOf(t) };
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

const copies = new WeakMap<object, MarkdownTableApi["copy"]>();

const menu = menuBase<TableMenuOptions>({
  kind: "markdown-table-formats",
  label: MARKDOWN_TABLE_MESSAGES.defaults.copyAs as string,
  toData: (options) => rowsOf(translatorFor(MARKDOWN_TABLE_MESSAGES, options)) as MenuData,
  sharedTrigger: "icon-button",
  onAction: (format, _run, context) => void copies.get(context)?.(format as MarkdownTableFormat),
});

export const markdownTablePrimitive: MarkdownTablePrimitive = definePrimitive({
  name: "kind-markdown-table",
  options: { markdown: "value", messages: "value", labels: "value" },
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
      if (!table || (format !== undefined && !isFormat(format))) return false;
      const { text, html } = tableCopy(table, format, context.options().markdown);
      return write(text, html);
    };
    copies.set(context, copy);
    return { copy, formatsMenu: menu.api(context) };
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
  agent: { actions: ["copy"], items: () => MARKDOWN_TABLE_FORMATS, closed: true },
});
