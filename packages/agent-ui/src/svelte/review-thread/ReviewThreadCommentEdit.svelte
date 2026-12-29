<!-- "Edit", for a comment with `canEdit` while `onEditComment` is set, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.CommentEdit> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.CommentEdit {...props} children={children ?? fallback} />
