import {
  type MarkdownTableFormatRow,
  type MenuPartState,
  type MenuTriggerState,
  markdownTablePrimitive,
} from "@kind-ui/agent-ui/core";
import { MenuTrigger } from "@ui-sdk/vue/menu";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h } from "vue";
import {
  KindMenu,
  KindMenuContent,
  KindMenuItem,
  KindMenuItemContent,
  menuProps,
  menuTriggerProps,
} from "./internal/menu.js";
import { useMessages, withProvided } from "./internal/messages.js";
import {
  KindScrollArea,
  KindScrollAreaContent,
  KindScrollAreaScrollbar,
  KindScrollAreaThumb,
  KindScrollAreaViewport,
} from "./internal/scroll-area.js";

const parts = createParts(markdownTablePrimitive, {
  root: "div",
  header: "div",
  copy: "button",
  formats: "span",
  "formats-trigger": "span",
  "formats-content": "span",
  table: "table",
});

// Hidden from agents, which use the table's own `copy`.
const formats = () =>
  h(parts.Formats, null, {
    default: ({ state }: { state: MenuPartState }) =>
      h(KindMenu, menuProps(state), () => [
        h(parts.FormatsTrigger, null, {
          default: ({ state }: { state: MenuTriggerState }) =>
            h(
              MenuTrigger,
              { ...menuTriggerProps(state), "data-kind-size": "sm", "data-agent-hidden": "" },
              () => h("span", { "data-menu-trigger-icon": "", "aria-hidden": "true" }),
            ),
        }),
        h(parts.FormatsContent, null, {
          default: ({ state }: { state: { rows: MarkdownTableFormatRow[] } }) =>
            h(KindMenuContent, { align: "end", sideOffset: 6, "data-agent-hidden": "" }, () =>
              state.rows.map(({ value, label }) =>
                h(KindMenuItem, { key: value, value, label }, () => h(KindMenuItemContent, { label })),
              ),
            ),
        }),
      ]),
  });

/**
 * A table with a copy button, and a menu that copies it as Markdown, CSV or HTML; its default slot holds the `thead` and `tbody`. Name it with `aria-label`. Set
 * `--kind-markdown-table-columns` to the column count so it scrolls sideways rather than squeezing its columns.
 */
export const MarkdownTable = defineComponent({
  name: "MarkdownTable",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const messages = useMessages();
    return () =>
      h(parts.Root, withProvided(attrs, messages), {
        ...slots,
        default: () => [
          h(parts.Header, null, { default: () => [h(parts.Copy), formats()], $stable: true }),
          h(KindScrollArea, null, () => [
            h(KindScrollAreaViewport, null, () =>
              h(KindScrollAreaContent, null, () => h(parts.Table, null, () => slots.default?.())),
            ),
            h(KindScrollAreaScrollbar, { orientation: "horizontal" }, () => h(KindScrollAreaThumb)),
          ]),
        ],
      });
  },
});
