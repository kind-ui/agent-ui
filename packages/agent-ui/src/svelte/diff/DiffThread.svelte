<!-- A comment thread's row, under the line it's on, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import DiffThreadCell from "./DiffThreadCell.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Thread> = $props();
</script>

{#snippet fallback()}<DiffThreadCell />{/snippet}

<parts.Thread {...props} children={children ?? fallback} />
