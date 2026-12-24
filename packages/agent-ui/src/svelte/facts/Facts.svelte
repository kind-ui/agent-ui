<!-- Facts as a description list: each label beside its value. Any `children` replace the default items. -->
<script lang="ts">
  import type { FactsState } from "@kind-ui/agent-ui/experimental/genui/facts";
  import type { ComponentProps } from "svelte";
  import FactsItem from "./FactsItem.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Root> = $props();
</script>

{#snippet fallback({ items }: Pick<FactsState, "items">)}{#each items as _, index (index)}<FactsItem value={String(index)} />{/each}{/snippet}

<parts.Root {...props} children={children ?? fallback} />
