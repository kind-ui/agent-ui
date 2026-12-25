<!-- How the lines show: split or unified, wrapped, whitespace ignored. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Tools> = $props();
</script>

{#snippet fallback()}<parts.SplitToggle /><parts.WrapToggle /><parts.WhitespaceToggle />{/snippet}

<parts.Tools {...props} children={children ?? fallback} />
