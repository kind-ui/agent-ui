<!--
  The column headers, then a `DiffChange`, `DiffLine`, `DiffPair`, `DiffThread` or `DiffComposer` for each row,
  keyed by its key, unless you pass children.
-->
<script lang="ts">
  import type { DiffColumn as DiffColumnView, DiffTableRow } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import DiffChange from "./DiffChange.svelte";
  import DiffColumn from "./DiffColumn.svelte";
  import DiffComposer from "./DiffComposer.svelte";
  import DiffLine from "./DiffLine.svelte";
  import DiffPair from "./DiffPair.svelte";
  import DiffThread from "./DiffThread.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Table> = $props();
</script>

{#snippet fallback({ rows, columns }: { rows: readonly DiffTableRow[]; columns: readonly DiffColumnView[] })}<parts.Head
    >{#each columns as { key } (key)}<DiffColumn value={key} />{/each}</parts.Head
  >{#each rows as { kind, key } (key)}{#if kind === "change"}<DiffChange value={key} />{:else if kind === "pair"}<DiffPair
        value={key}
      />{:else if kind === "thread"}<DiffThread value={key} />{:else if kind === "composer"}<DiffComposer
        value={key}
      />{:else}<DiffLine value={key} />{/if}{/each}{/snippet}

<parts.Table {...props} children={children ?? fallback} />
