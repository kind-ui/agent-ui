<!--
  A run's changed files: a list with each file's lines added and removed and its change, beside the selected file's
  Diff, with the run's counts, Keep all and Undo all above it. `]` and `[` select the next and previous file. With
  `collapsible`, it folds to a header line with Review. Any `children` replace the header and the body.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import ChangeReviewBody from "./ChangeReviewBody.svelte";
  import ChangeReviewHeader from "./ChangeReviewHeader.svelte";
  import { parts } from "./parts.js";

  let {
    children,
    selected = $bindable(),
    expanded = $bindable(),
    view = $bindable(),
    ...props
  }: ComponentProps<typeof parts.Root> = $props();
</script>

{#snippet fallback()}<ChangeReviewHeader /><ChangeReviewBody />{/snippet}

<!-- `view` is read as a copy, so a host that changes it in place changes the Diff too. -->
<parts.Root
  {...props}
  bind:selected
  bind:expanded
  bind:view={() => view && { ...view }, (next) => (view = next)}
  children={children ?? fallback}
/>
