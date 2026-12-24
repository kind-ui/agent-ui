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
import { type MarkdownTableFormat, tableCopy } from "./formats.js";

export type MarkdownTableOptions = {
  /** The table's Markdown, which "Copy as Markdown" writes. Defaults to one made from its cells' text. */
  markdown?: string;
};

export type MarkdownTableState = MenuBaseState & { copied: boolean };

export type MarkdownTableApi = {
  /**
   * Copies the table: as tab-separated text, a row per line, or in a `format`. `"html"` pastes as a table in a
   * document and as markup in an editor. Resolves with whether the copy went through.
   */
  copy: (format?: MarkdownTableFormat) => Promise<boolean>;
  /** The formats menu, built on `menuBase`. */
  formatsMenu: MenuBaseApi;
};

/** The formats menu's rows. */
export const MARKDOWN_TABLE_FORMATS: { value: MarkdownTableFormat; label: string }[] = [
  { value: "markdown", label: "Copy as Markdown" },
  { value: "csv", label: "Copy as CSV" },
  { value: "html", label: "Copy as HTML" },
];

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
    Record<"root" | "header" | "copy" | "formats-content" | "table", MarkdownTableSlot> & {
      formats: MarkdownTableSlot<MenuPartState>;
      "formats-trigger": MarkdownTableSlot<MenuTriggerState>;
    }
  >
>;

const isFormat = (format: unknown) => MARKDOWN_TABLE_FORMATS.some(({ value }) => value === format);

const copies = new WeakMap<object, MarkdownTableApi["copy"]>();

const menu = menuBase<MarkdownTableOptions & MenuBaseOptions>({
  kind: "markdown-table-formats",
  label: "Copy as",
  toData: () => MARKDOWN_TABLE_FORMATS as MenuData,
  sharedTrigger: "icon-button",
  onAction: (format, _run, context) => void copies.get(context)?.(format as MarkdownTableFormat),
});

export const markdownTablePrimitive: MarkdownTablePrimitive = definePrimitive({
  name: "kind-markdown-table",
  options: { markdown: "value" },
  state: (): MarkdownTableState => ({ ...menu.state({}), copied: false }),
  api: (context): MarkdownTableApi => {
    const write = createCopy(context);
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
        "aria-label": "Copy table",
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
    "formats-content": slot({
      attrs: (state) => ({ "data-menu-part": "content", "data-motion": state.motion }),
    }),
    table: slot({}),
  }),
  agent: { actions: ["copy"], items: () => MARKDOWN_TABLE_FORMATS, closed: true },
});
