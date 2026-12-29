<script lang="ts">
import { confirmationHost } from "../../shared/confirmation.js";

export const variants = ["all", "many-10", "many-500", "result-chrome"] as const;

const { host, approve, deny } = confirmationHost();
</script>

<script setup lang="ts">
import type { ToolCall } from "@kind-ui/agent-ui";
import { TOOL_FILE_CHANGE, type ToolOptions } from "@kind-ui/agent-ui/core";
import { h, onMounted, shallowRef } from "vue";
import { Diff } from "../../../../src/vue/diff.js";
import { Tool, ToolResults } from "../../../../src/vue/tool.js";
import { expose } from "../../shared/expose.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

type Row = Pick<ToolOptions, "status" | "error" | "motion" | "label" | "onApprove" | "onDeny" | "onRetry"> & {
  call: ToolCall;
};

const call = (name: string, fields: Partial<ToolCall> = {}): ToolCall => ({
  toolCallId: name,
  name,
  dynamic: false,
  input: { state: "ready", value: { query: "steps" } },
  ...fields,
});

// Each retry waits for the test to resolve it.
const retries: { reason: string; source: string; resolve(): void }[] = [];

const all: Record<string, Row> = {
  search: { call: call("search_docs", { input: { state: "streaming", value: { query: "ste" } } }) },
  read: { call: call("read_file", { input: { state: "ready", value: { path: "README.md" } } }) },
  run: { call: call("run_tests") },
  approve: {
    call: call("delete_file", { approval: { approvalId: "a1", generation: 1, state: "requested" } }),
    onApprove: approve,
    onDeny: deny,
  },
  done: { call: call("summarize", { output: { state: "available", value: "Found **3** results." } }) },
  failed: {
    call: call("fetch_url", { outcome: "error" }),
    error: { message: "Request timed out after 30 s." },
  },
  retry: {
    call: call("fetch_page", { outcome: "error" }),
    error: { message: "Rate limited." },
    onRetry: ({ reason, source }) =>
      new Promise<void>((resolve) => void retries.push({ reason, source, resolve })),
  },
};

const many = (size: number) =>
  Object.fromEntries(Array.from({ length: size }, (_, i) => [`tool-${i}`, { call: call(`tool_${i}`) }]));

const resultRenderers = {
  [TOOL_FILE_CHANGE]: {
    render: () => h(Diff, { id: "result-diff" }),
    chrome: false as const,
  },
};

const rows = shallowRef<Record<string, Row>>(
  props.variant === "all" ? all : many(Number(props.variant.slice("many-".length))),
);

const update = (id: string, next: (row: Row) => Row) => {
  rows.value = { ...rows.value, [id]: next(rows.value[id] as Row) };
};

onMounted(() =>
  expose({
    kindHost: host,
    kindTool: {
      retries,
      set: (id: string, next: Partial<Row>) => update(id, (row) => ({ ...row, ...next })),
      setCall: (id: string, next: Partial<ToolCall>) =>
        update(id, (row) => ({ ...row, call: { ...row.call, ...next } })),
    },
  }),
);
</script>

<template>
  <div class="flex w-[28rem] flex-col gap-2 p-6">
    <ToolResults v-if="props.variant === 'result-chrome'" :renderers="resultRenderers">
      <Tool
        id="result-chrome"
        :result-kind="TOOL_FILE_CHANGE"
        :call="call('change_file', { output: { state: 'preliminary', value: { path: 'src/example.ts' } } })"
      />
    </ToolResults>
    <Tool v-else v-for="(row, id) in rows" :id="id" :key="id" v-bind="row" />
  </div>
</template>
