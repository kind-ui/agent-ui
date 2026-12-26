<!-- "Line 12", its status and "2 comments", which opens and folds the thread, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ThreadToggle> = $props();
</script>

{#snippet fallback({ title, status, count }: { title: string; status: string; count: string })}<span
    data-diff-thread-title="">{title}</span
  >{#if status}<span data-diff-thread-status="">{status}</span>{/if}<span data-diff-thread-count="">{count}</span
  >{/snippet}

<parts.ThreadToggle {...props} children={children ?? fallback} />
