<!-- After a thread's title while it has `meta`: a badge for each, unless you pass children. -->
<script lang="ts">
  import type { ThreadListMetaState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Meta> = $props();
</script>

{#snippet fallback({ items }: ThreadListMetaState)}{#each items as item, index (index)}<span data-kind-badge=""
      >{item}</span
    >{/each}{/snippet}

<parts.Meta {...props} children={children ?? fallback} />
