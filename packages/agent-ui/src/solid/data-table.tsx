import { type DataTableRowView, dataTablePrimitive } from "@kind-ui/agent-ui/experimental/genui/data-table";
import { type ComponentProps, Dynamic } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, Show } from "solid-js";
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

export type DataTableProps = Omit<ComponentProps<typeof parts.Root>, "children">;

/**
 * Rows of typed values under sortable column headings, with a copy button. Numbers end-align in tabular figures,
 * dates read in the locale and links open in a new tab. Rows streamed in render only themselves.
 */
export function DataTable(props: DataTableProps) {
  return (
    <parts.Root {...props}>
      <parts.Caption>{(state) => state.caption}</parts.Caption>
      <parts.Header>
        <parts.Copy />
      </parts.Header>
      <KindScrollArea>
        <KindScrollAreaViewport>
          <KindScrollAreaContent>
            <parts.Table>
              {(state) => (
                <>
                  <thead>
                    <tr>
                      <For each={state.columns} keyed={(column) => column.key}>
                        {(column) => (
                          <parts.Column value={column().key}>
                            <parts.Sort value={column().key}>{(sort) => sort.label}</parts.Sort>
                          </parts.Column>
                        )}
                      </For>
                    </tr>
                  </thead>
                  <parts.Body>
                    {(body) => (
                      <For each={body.rows} keyed={(row) => row.key}>
                        {(row, index) => (
                          <DataTableRow
                            row={row()}
                            position={body.start === null ? undefined : body.start + index() + 2}
                          />
                        )}
                      </For>
                    )}
                  </parts.Body>
                </>
              )}
            </parts.Table>
          </KindScrollAreaContent>
        </KindScrollAreaViewport>
        <KindScrollAreaScrollbar orientation="horizontal">
          <KindScrollAreaThumb />
        </KindScrollAreaScrollbar>
      </KindScrollArea>
    </parts.Root>
  );
}

function DataTableRow(props: { row: DataTableRowView; position?: number }) {
  return (
    <tr aria-rowindex={props.position}>
      <For each={props.row.cells} keyed={(cell) => cell.key}>
        {(cell, index) => (
          <Dynamic
            component={index() === 0 ? "th" : "td"}
            scope={index() === 0 ? "row" : undefined}
            data-type={cell().type}
            data-align={cell().align}
          >
            <Show
              when={cell().href}
              fallback={
                <Show when={cell().datetime} fallback={cell().text}>
                  {(datetime) => <time datetime={datetime()}>{cell().text}</time>}
                </Show>
              }
            >
              {(href) => (
                <a href={href()} target="_blank" rel="noreferrer">
                  {cell().text}
                </a>
              )}
            </Show>
          </Dynamic>
        )}
      </For>
    </tr>
  );
}
