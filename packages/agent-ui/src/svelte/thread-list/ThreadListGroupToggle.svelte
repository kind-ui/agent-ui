<!--
  Folds or unfolds a group's rows, by its heading's row key, with `collapsibleGroups`. A chevron, the group's words and
  its count unless you pass children.
-->
<script lang="ts">
  import type { ThreadListGroupState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.GroupToggle> = $props();
</script>

{#snippet fallback({ label, count }: ThreadListGroupState)}<span data-thread-list-icon="chevron" aria-hidden="true"
  ></span>{label}{#if count}{" "}<span data-thread-list-count="">{count}</span>{/if}{/snippet}

<parts.GroupToggle {...props} children={children ?? fallback} />
