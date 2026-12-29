<!--
  A group's heading, by its row key, with its count when grouped by status, and with `collapsibleGroups` a
  `ThreadListGroupToggle` holding them.
-->
<script lang="ts">
  import type { ThreadListGroupState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ThreadListGroupToggle from "./ThreadListGroupToggle.svelte";

  let props: ComponentProps<typeof parts.Heading> = $props();
</script>

<parts.Heading {...props}>
  <parts.HeadingCell value={props.value}>
    {#snippet children({ value, label, count, collapsible }: ThreadListGroupState)}{#if collapsible}<ThreadListGroupToggle
          {value}
        />{:else}{label}{#if count}{" "}<span data-thread-list-count="">{count}</span>{/if}{/if}{/snippet}
  </parts.HeadingCell>
</parts.Heading>
