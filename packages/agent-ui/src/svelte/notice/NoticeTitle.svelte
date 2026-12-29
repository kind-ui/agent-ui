<!-- The root's `heading`, else its `label`, unless you pass a `children` snippet. Rendered only with one of them. -->
<script lang="ts">
  import type { ComponentProps, Snippet } from "svelte";
  import { parts } from "./index.js";

  let { children, ...props }: ComponentProps<typeof parts.Title> = $props();
</script>

{#snippet label({ label, heading }: { label: string; heading: unknown })}{#if typeof heading === "function"}{@render (
      heading as Snippet
    )()}{:else if typeof heading === "string"}{heading}{:else}{label}{/if}{/snippet}

<parts.Title {...props} children={children ?? label} />
