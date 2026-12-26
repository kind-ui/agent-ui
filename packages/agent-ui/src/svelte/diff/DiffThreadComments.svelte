<!-- A `DiffComment` for each comment, while the thread is open, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import DiffComment from "./DiffComment.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ThreadComments> = $props();
</script>

{#snippet fallback({ comments }: { comments: readonly string[] })}{#each comments as key (key)}<DiffComment
      value={key}
    />{/each}{/snippet}

<parts.ThreadComments {...props} children={children ?? fallback} />
