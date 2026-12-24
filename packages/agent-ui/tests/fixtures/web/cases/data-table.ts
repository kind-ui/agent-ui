import type { DataTableOptions, DataTableSort } from "@kind-ui/agent-ui/experimental/genui/data-table";
import { defineDataTable } from "../../../../src/web/data-table.js";
import {
  deployColumns,
  deployRows,
  planColumns,
  planRows,
  streamColumns,
  streamRow,
  streamRows,
} from "../../shared/data-table.js";

type Table = DataTableOptions & { id: string };

const recorded: { sorts: [string | null, string][] } = { sorts: [] };

const place = (root: HTMLElement, tables: Table[]) => {
  defineDataTable();
  const column = document.createElement("div");
  column.className = "flex w-[48rem] max-w-[calc(100vw-2rem)] flex-col gap-6 p-4";
  const elements = new Map<string, HTMLElementTagNameMap["kind-data-table"]>();
  for (const { id, columns, rows, caption, sort } of tables) {
    const table = document.createElement("kind-data-table");
    table.id = id;
    table.timeZone = "UTC";
    if (caption) table.caption = caption;
    table.columns = columns;
    table.rows = rows;
    // Web has no controlled options: the owner sets `defaultSort` and refuses the presses it doesn't take.
    if (sort !== undefined) table.defaultSort = sort;
    table.addEventListener("sortchange", (event) => {
      const { value, reason } = event.detail;
      recorded.sorts.push([value ? `${value.key} ${value.direction}` : null, reason]);
      if (sort !== undefined && reason === "sort-press") event.preventDefault();
    });
    elements.set(id, table);
    column.append(table);
  }
  root.append(column);
  Object.assign(window, {
    kindHost: recorded,
    kindTable: {
      append: (id: string) => {
        const table = elements.get(id);
        if (table) table.rows = [...(table.rows ?? []), streamRow(table.rows?.length ?? 0)];
      },
      edit: (id: string, index: number) => {
        const table = elements.get(id);
        if (table) {
          table.rows = (table.rows ?? []).map((row, at) =>
            at === index ? { ...row, requests: Number(row.requests) + 1 } : row,
          );
        }
      },
      sort: (id: string, sort: DataTableSort | null) => {
        const table = elements.get(id);
        if (table) table.sort = sort;
      },
    },
  });
};

export const cases = {
  all: (root: HTMLElement) =>
    place(root, [
      { id: "deploys", caption: "Deployments", columns: deployColumns, rows: deployRows },
      { id: "plans", caption: "Plans", columns: planColumns, rows: planRows },
    ]),
  owned: (root: HTMLElement) =>
    place(root, [
      {
        id: "deploys",
        columns: deployColumns,
        rows: deployRows,
        sort: { key: "cost", direction: "descending" },
      },
    ]),
  "stream-10": (root: HTMLElement) =>
    place(root, [{ id: "stream", columns: streamColumns, rows: streamRows(10) }]),
  "stream-1000": (root: HTMLElement) =>
    place(root, [{ id: "stream", columns: streamColumns, rows: streamRows(1000) }]),
};
