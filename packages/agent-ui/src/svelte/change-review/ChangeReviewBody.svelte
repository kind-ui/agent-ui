<!-- The list beside the Diff, unless you pass children; a collapsible review shows it while expanded. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import ChangeReviewDiff from "./ChangeReviewDiff.svelte";
  import ChangeReviewList from "./ChangeReviewList.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Body> = $props();
</script>

{#snippet fallback()}<ChangeReviewList /><ChangeReviewDiff />{/snippet}

<parts.Body {...props} children={children ?? fallback} />
