<script module lang="ts">
  import { confirmationHost } from "../../shared/confirmation.js";

  export const variants = ["all", "many-10", "many-500", "result-chrome"];

  const { host, approve, deny } = confirmationHost();
</script>

<script lang="ts">
  import type { ToolCall } from "@kind-ui/agent-ui";
  import { TOOL_FILE_CHANGE, type ToolOptions, type ToolResult } from "@kind-ui/agent-ui/core";
  import { Diff } from "../../../../src/svelte/diff/index.js";
  import { Tool, ToolResults } from "../../../../src/svelte/tool/index.js";
  import { expose } from "../../shared/expose.js";

  type Row = Pick<ToolOptions, "status" | "error" | "motion" | "label" | "onApprove" | "onDeny" | "onRetry"> & {
    call: ToolCall;
  };

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const call = (name: string, fields: Partial<ToolCall> = {}): ToolCall => ({
    toolCallId: name,
    name,
    dynamic: false,
    input: { state: "ready", value: { query: "steps" } },
    ...fields,
  });

  // Each retry waits for the test to resolve it.
  const retries: { reason: string; source: string; resolve(): void }[] = [];

  const initial = (): Record<string, Row> => ({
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
  });

  const many = (size: number): Record<string, Row> =>
    Object.fromEntries(Array.from({ length: size }, (_, i) => [`tool-${i}`, { call: call(`tool_${i}`) }]));

  // One signal per row, as React's memoized rows, so an update to one tool reads no other tool's props.
  class Box {
    row: Row = $state.raw() as Row;
    constructor(row: Row) {
      this.row = row;
    }
  }

  const rows = Object.fromEntries(
    // svelte-ignore state_referenced_locally
    Object.entries(variant === "many-10" ? many(10) : variant === "many-500" ? many(500) : initial()).map(
      ([id, row]) => [id, new Box(row)],
    ),
  );

  const update = (id: string, next: (row: Row) => Row) => {
    const box = rows[id] as Box;
    box.row = next(box.row);
  };

  expose({
    kindHost: host,
    kindTool: {
      retries,
      set: (id: string, next: Partial<Row>) => update(id, (row) => ({ ...row, ...next })),
      setCall: (id: string, next: Partial<ToolCall>) =>
        update(id, (row) => ({ ...row, call: { ...row.call, ...next } })),
    },
  });
</script>

{#snippet resultRenderer(_result: ToolResult)}
  <Diff id="result-diff" />
{/snippet}

<div class="flex w-[28rem] flex-col gap-2 p-6"
  >{#if variant === "result-chrome"}<ToolResults
    renderers={{ [TOOL_FILE_CHANGE]: { render: resultRenderer, chrome: false } }}
  >
    <Tool
      id="result-chrome"
      resultKind={TOOL_FILE_CHANGE}
      call={call("change_file", { output: { state: "preliminary", value: { path: "src/example.ts" } } })}
    />
  </ToolResults>{:else}{#each Object.entries(rows) as [id, box] (id)}<Tool {id} {...box.row}
  />{/each}{/if}</div>
