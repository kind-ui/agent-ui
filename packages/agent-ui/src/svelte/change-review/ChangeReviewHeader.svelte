<!-- A collapsible review's line: its title, counts and Review, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import ChangeReviewCounts from "./ChangeReviewCounts.svelte";
  import ChangeReviewTitle from "./ChangeReviewTitle.svelte";
  import ChangeReviewTrigger from "./ChangeReviewTrigger.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Header> = $props();
</script>

{#snippet fallback()}<ChangeReviewTitle />{" "}<ChangeReviewCounts />{" "}<ChangeReviewTrigger />{/snippet}

<parts.Header {...props} children={children ?? fallback} />
