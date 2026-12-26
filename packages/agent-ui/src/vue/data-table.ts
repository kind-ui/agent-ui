import {
  type DataTableColumnView,
  type DataTableRowView,
  dataTablePrimitive,
} from "@kind-ui/agent-ui/experimental/genui/data-table";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h, type PropType, type Slot } from "vue";
import {
  KindScrollArea,
  KindScrollAreaContent,
  KindScrollAreaScrollbar,
  KindScrollAreaThumb,
  KindScrollAreaViewport,
} from "./internal/scroll-area.js";

const parts = createParts(dataTablePrimitive, {
  root: "div",
  caption: "div",
  header: "div",
  copy: "button",
  table: "table",
  column: "th",
  sort: "button",
  body: "tbody",
});

// Updated only when its row changes, so a streamed row renders only itself.
const DataTableRow = defineComponent({
  name: "DataTableRow",
  props: { row: { type: Object as PropType<DataTableRowView>, required: true }, position: Number },
  setup(props) {
    return () =>
      h(
        "tr",
        { "aria-rowindex": props.position },
        props.row.cells.map((cell, index) =>
          h(
            index === 0 ? "th" : "td",
            {
              key: cell.key,
              scope: index === 0 ? "row" : undefined,
              "data-type": cell.type,
              "data-align": cell.align,
            },
            cell.href
              ? h("a", { href: cell.href, target: "_blank", rel: "noreferrer" }, cell.text)
              : cell.datetime
                ? h("time", { datetime: cell.datetime }, cell.text)
                : cell.text,
          ),
        ),
      );
  },
});

// `$stable` tells Vue these slots never change, so a part that renders again doesn't render the parts inside it.
const stable = (slot: Slot) => ({ default: slot, $stable: true });

// Slot state is a proxy that answers reads, so each key is read by name.
const label = stable(({ state }) => state.label);
const rows = stable(({ state }) =>
  (state.rows as readonly DataTableRowView[]).map((row, index) =>
    h(DataTableRow, {
      key: row.key,
      row,
      position: state.start === null ? undefined : state.start + index + 2,
    }),
  ),
);
const table = stable(({ state }) => [
  h(
    "thead",
    h(
      "tr",
      (state.columns as readonly DataTableColumnView[]).map((column) =>
        h(
          parts.Column,
          { key: column.key, value: column.key },
          stable(() => [h(parts.Sort, { value: column.key }, label)]),
        ),
      ),
    ),
  ),
  h(parts.Body, null, rows),
]);
const caption = stable(({ state }) => state.caption);
const content = stable(() => [
  h(parts.Caption, null, caption),
  h(
    parts.Header,
    null,
    stable(() => [h(parts.Copy)]),
  ),
  h(
    KindScrollArea,
    null,
    stable(() => [
      h(
        KindScrollAreaViewport,
        null,
        stable(() => [
          h(
            KindScrollAreaContent,
            null,
            stable(() => [h(parts.Table, null, table)]),
          ),
        ]),
      ),
      h(
        KindScrollAreaScrollbar,
        { orientation: "horizontal" },
        stable(() => [h(KindScrollAreaThumb)]),
      ),
    ]),
  ),
]);

/**
 * Rows of typed values under sortable column headings, with a copy button. Numbers end-align in tabular figures,
 * dates read in the locale and links open in a new tab. Rows streamed in render only themselves.
 */
export const DataTable = defineComponent({
  name: "DataTable",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => h(parts.Root, attrs, { ...slots, ...content });
  },
}) as unknown as typeof parts.Root;
