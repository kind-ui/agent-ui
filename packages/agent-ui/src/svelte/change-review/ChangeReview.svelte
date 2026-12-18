<!--
  A run's changed files: a list with each file's lines added and removed and its change, beside the selected file's
  Diff, with the run's counts, Keep all and Undo all above it. `]` and `[` select the next and previous file. Any
  `children` replace the list and the Diff.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import ChangeReviewDiff from "./ChangeReviewDiff.svelte";
  import ChangeReviewList from "./ChangeReviewList.svelte";
  import { parts } from "./parts.js";

  let { children, selected = $bindable(), ...props }: ComponentProps<typeof parts.Root> = $props();
</script>

{#snippet fallback()}<ChangeReviewList /><ChangeReviewDiff />{/snippet}

<parts.Root {...props} bind:selected children={children ?? fallback} />
