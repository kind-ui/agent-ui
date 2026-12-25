<!--
  One file's changes, or a run's: a summary with Keep all and Undo all, then each file's row with its own Keep and
  Undo, opening to its lines. Any `children` replace the default parts.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import DiffList from "./DiffList.svelte";
  import DiffSummary from "./DiffSummary.svelte";
  import { parts } from "./parts.js";

  let { children, open = $bindable(), view = $bindable(), ...props }: ComponentProps<typeof parts.Root> = $props();
</script>

{#snippet fallback()}<DiffSummary /><DiffList />{/snippet}

<!-- `view` is read as a copy, so a host that changes it in place changes the Diff too. -->
<parts.Root
  {...props}
  bind:open
  bind:view={() => view && { ...view }, (next) => (view = next)}
  children={children ?? fallback}
/>
