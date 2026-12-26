<!-- The row a comment or reply is written in, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import DiffComposerCell from "./DiffComposerCell.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Composer> = $props();
</script>

{#snippet fallback()}<DiffComposerCell />{/snippet}

<parts.Composer {...props} children={children ?? fallback} />
