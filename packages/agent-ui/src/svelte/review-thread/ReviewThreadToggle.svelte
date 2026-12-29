<!-- Its title, its status and "2 comments", which opens and folds it, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Toggle> = $props();
</script>

{#snippet fallback({ title, status, count }: { title: string; status: string; count: string })}<span
    data-review-thread-title="">{title}</span
  >{#if status}<span data-review-thread-status="">{status}</span>{/if}<span data-review-thread-count=""
    >{count}</span
  >{/snippet}

<parts.Toggle {...props} children={children ?? fallback} />
