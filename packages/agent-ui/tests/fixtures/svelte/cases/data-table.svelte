<script module lang="ts">
  export const variants = ["all", "owned", "stream-10", "stream-1000"];
</script>

<script lang="ts">
  import type { DataTableOptions, DataTableSort, DataTableSortChangeReason } from "@kind-ui/agent-ui/experimental/genui/data-table";
  import { DataTable } from "../../../../src/svelte/data-table/index.js";
  import { expose } from "../../shared/expose.js";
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

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const first = (): Table[] => {
    if (variant === "owned") {
      return [
        { id: "deploys", columns: deployColumns, rows: deployRows, sort: { key: "cost", direction: "descending" } },
      ];
    }
    if (variant.startsWith("stream-")) {
      return [{ id: "stream", columns: streamColumns, rows: streamRows(Number(variant.slice(7))) }];
    }
    return [
      { id: "deploys", caption: "Deployments", columns: deployColumns, rows: deployRows },
      { id: "plans", caption: "Plans", columns: planColumns, rows: planRows },
    ];
  };

  let tables: Table[] = $state.raw(first());
  const recorded: { sorts: [string | null, string][] } = { sorts: [] };

  const update = (id: string, next: (table: Table) => Table) => {
    tables = tables.map((table) => (table.id === id ? next(table) : table));
  };

  const onSortChange = (sort: DataTableSort | null, details: { reason: DataTableSortChangeReason }) => {
    recorded.sorts.push([sort ? `${sort.key} ${sort.direction}` : null, details.reason]);
  };

  expose({
    kindHost: recorded,
    kindTable: {
      append: (id: string) =>
        update(id, (table) => ({ ...table, rows: [...(table.rows ?? []), streamRow(table.rows?.length ?? 0)] })),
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
</script>

<div class="flex w-[48rem] max-w-[calc(100vw-2rem)] flex-col gap-6 p-4">
  {#each tables as table (table.id)}
    <DataTable
      id={table.id}
      timeZone="UTC"
      caption={table.caption}
      columns={table.columns}
      rows={table.rows}
      bind:sort={() => table.sort, () => {}}
      {onSortChange}
    />
  {/each}
</div>
