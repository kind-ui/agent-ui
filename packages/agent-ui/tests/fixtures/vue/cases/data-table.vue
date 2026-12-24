<script lang="ts">
export const variants = ["all", "owned", "stream-10", "stream-1000"] as const;
</script>

<script setup lang="ts">
import type { DataTableOptions, DataTableSort, DataTableSortChangeReason } from "@kind-ui/agent-ui/experimental/genui/data-table";
import { onMounted, shallowRef } from "vue";
import { DataTable } from "../../../../src/vue/data-table.js";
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

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const first: Record<string, Table[]> = {
  all: [
    { id: "deploys", caption: "Deployments", columns: deployColumns, rows: deployRows },
    { id: "plans", caption: "Plans", columns: planColumns, rows: planRows },
  ],
  owned: [
    { id: "deploys", columns: deployColumns, rows: deployRows, sort: { key: "cost", direction: "descending" } },
  ],
  "stream-10": [{ id: "stream", columns: streamColumns, rows: streamRows(10) }],
  "stream-1000": [{ id: "stream", columns: streamColumns, rows: streamRows(1000) }],
};

const tables = shallowRef<Table[]>(first[props.variant] ?? []);
const recorded: { sorts: [string | null, string][] } = { sorts: [] };

const update = (id: string, next: (table: Table) => Table) => {
  tables.value = tables.value.map((table) => (table.id === id ? next(table) : table));
};

const onSortChange = (sort: DataTableSort | null, details: { reason: DataTableSortChangeReason }) => {
  recorded.sorts.push([sort ? `${sort.key} ${sort.direction}` : null, details.reason]);
};

onMounted(() =>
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
  }),
);
</script>

<template>
  <p v-if="!first[props.variant]" data-no-case>No case</p>
  <div v-else class="flex w-[48rem] max-w-[calc(100vw-2rem)] flex-col gap-6 p-4">
    <DataTable
      v-for="table in tables"
      :id="table.id"
      :key="table.id"
      time-zone="UTC"
      :caption="table.caption"
      :columns="table.columns"
      :rows="table.rows"
      :sort="table.sort"
      @sort-change="onSortChange"
    />
  </div>
</template>
