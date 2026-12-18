<!-- "+12 −3", read as "12 additions, 3 deletions", unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import Counts from "../diff/Counts.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Counts> = $props();
</script>

{#snippet fallback({ added, removed, name }: { added: string; removed: string; name: string })}<Counts
    {added}
    {removed}
    {name}
  />{/snippet}

<parts.Counts {...props} children={children ?? fallback} />
