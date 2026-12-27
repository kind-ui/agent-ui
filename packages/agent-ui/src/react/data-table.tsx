"use client";

import { type DataTableRowView, dataTablePrimitive } from "@kind-ui/agent-ui/experimental/genui/data-table";
import { createParts } from "@ui-sdk/react/primitive";
import { type ComponentProps, memo } from "react";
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
  return <parts.Root {...props}>{PARTS}</parts.Root>;
}

// Kept while its row is, so a streamed row renders only itself.
const DataTableRow = /* @__PURE__ */ memo(function DataTableRow({
  row,
  position,
}: {
  row: DataTableRowView;
  position?: number | undefined;
}) {
  return (
    <tr aria-rowindex={position}>
      {row.cells.map((cell, index) => {
        const Cell = index === 0 ? "th" : "td";
        return (
          <Cell
            key={cell.key}
            scope={index === 0 ? "row" : undefined}
            data-type={cell.type}
            data-align={cell.align}
          >
            {cell.href ? (
              <a href={cell.href} target="_blank" rel="noreferrer">
                {cell.text}
              </a>
            ) : cell.datetime ? (
              <time dateTime={cell.datetime}>{cell.text}</time>
            ) : (
              cell.text
            )}
          </Cell>
        );
      })}
    </tr>
  );
});

// Shared, so a streamed row doesn't render the frame's parts again.
const PARTS = (
  <>
    <parts.Caption>{({ caption }) => caption}</parts.Caption>
    <parts.Header>
      <parts.Copy />
    </parts.Header>
    <KindScrollArea>
      <KindScrollAreaViewport>
        <KindScrollAreaContent>
          <parts.Table>
            {({ columns }) => (
              <>
                <thead>
                  <tr>
                    {columns.map((column) => (
                      <parts.Column key={column.key} value={column.key}>
                        <parts.Sort value={column.key}>{({ label }) => label}</parts.Sort>
                      </parts.Column>
                    ))}
                  </tr>
                </thead>
                <parts.Body>
                  {({ rows, start }) =>
                    rows.map((row, index) => (
                      <DataTableRow
                        key={row.key}
                        row={row}
                        position={start === null ? undefined : start + index + 2}
                      />
                    ))
                  }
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
  </>
);
