<!-- The variant's status mark, or the root's `icon` snippet, unless you pass a `children` snippet. -->
<script lang="ts">
  import type { ComponentProps, Snippet } from "svelte";
  import { parts } from "./index.js";

  let { children, ...props }: ComponentProps<typeof parts.Icon> = $props();
</script>

{#snippet own({ icon }: { icon: unknown })}{#if typeof icon === "function"}{@render (icon as Snippet)()}{/if}{/snippet}

<parts.Icon {...props} children={children ?? own} />
