<!-- In the split layout, an old line beside the new one, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import DiffLine from "./DiffLine.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Pair> = $props();
</script>

{#snippet fallback(state: { old: string; new: string })}<DiffLine value={state.old} /><DiffLine
    value={state.new}
  />{/snippet}

<parts.Pair {...props} children={children ?? fallback} />
