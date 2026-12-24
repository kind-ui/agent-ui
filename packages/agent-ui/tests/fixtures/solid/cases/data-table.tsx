import type { DataTableOptions, DataTableSort } from "@kind-ui/agent-ui/experimental/genui/data-table";
import { createSignal, For } from "solid-js";
import { DataTable } from "../../../../src/solid/data-table.js";
import {
  deployColumns,
  deployRows,
  planColumns,
  planRows,
  streamColumns,
  streamRow,
  streamRows,
} from "../../shared/data-table.js";
import { expose } from "../../shared/expose.js";

type Table = DataTableOptions & { id: string };

const recorded: { sorts: [string | null, string][] } = { sorts: [] };

function Tables(props: { tables: Table[] }) {
  const [tables, setTables] = createSignal(props.tables);
  const update = (id: string, next: (table: Table) => Table) =>
    setTables((all) => all.map((table) => (table.id === id ? next(table) : table)));
  expose({
    kindHost: recorded,
    kindTable: {
      append: (id: string) =>
        update(id, (table) => ({
          ...table,
          rows: [...(table.rows ?? []), streamRow(table.rows?.length ?? 0)],
        })),
      sort: (id: string, sort: DataTableSort | null) => update(id, (table) => ({ ...table, sort })),
      edit: (id: string, index: number) =>
        update(id, (table) => ({
          ...table,
          rows: (table.rows ?? []).map((row, at) =>
            at === index ? { ...row, requests: Number(row.requests) + 1 } : row,
          ),
        })),
    },
  });
  return (
    <div class="flex w-[48rem] max-w-[calc(100vw-2rem)] flex-col gap-6 p-4">
      <For each={tables()} keyed={(table) => table.id}>
        {(table) => (
          <DataTable
            id={table().id}
            timeZone="UTC"
            caption={table().caption}
            columns={table().columns}
            rows={table().rows}
            sort={table().sort}
            onSortChange={(sort, details) => {
              recorded.sorts.push([sort ? `${sort.key} ${sort.direction}` : null, details.reason]);
            }}
          />
        )}
      </For>
    </div>
  );
}

const all: Table[] = [
  { id: "deploys", caption: "Deployments", columns: deployColumns, rows: deployRows },
  { id: "plans", caption: "Plans", columns: planColumns, rows: planRows },
];

export const cases = {
  all: () => <Tables tables={all} />,
  owned: () => (
    <Tables
      tables={[
        {
          id: "deploys",
          columns: deployColumns,
          rows: deployRows,
          sort: { key: "cost", direction: "descending" },
        },
      ]}
    />
  ),
  "stream-10": () => <Tables tables={[{ id: "stream", columns: streamColumns, rows: streamRows(10) }]} />,
  "stream-1000": () => <Tables tables={[{ id: "stream", columns: streamColumns, rows: streamRows(1000) }]} />,
};
