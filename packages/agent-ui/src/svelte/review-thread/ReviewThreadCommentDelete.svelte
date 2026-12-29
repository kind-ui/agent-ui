<!-- "Delete", for a comment with `canDelete` while `onDeleteComment` is set, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.CommentDelete> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.CommentDelete {...props} children={children ?? fallback} />
