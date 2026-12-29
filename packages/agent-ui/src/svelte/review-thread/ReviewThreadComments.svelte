<!-- A `ReviewThreadComment` for each comment, while it's open, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ReviewThreadComment from "./ReviewThreadComment.svelte";

  let { children, ...props }: ComponentProps<typeof parts.Comments> = $props();
</script>

{#snippet fallback({ comments }: { comments: readonly string[] })}{#each comments as key (key)}<ReviewThreadComment
      value={key}
    />{/each}{/snippet}

<parts.Comments {...props} children={children ?? fallback} />
