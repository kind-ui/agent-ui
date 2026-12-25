<!-- Its author's name and its text, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Comment> = $props();
</script>

{#snippet fallback({ author, body }: { author: string | undefined; body: string })}{#if author}<span
      data-diff-comment-author="">{author}</span
    >{/if}<span data-diff-comment-body="">{body}</span>{/snippet}

<parts.Comment {...props} children={children ?? fallback} />
