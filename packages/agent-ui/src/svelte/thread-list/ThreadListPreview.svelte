<!-- A thread's full title, status, time, summary and `preview`, unless you pass children. -->
<script lang="ts">
  import type { ThreadListPreviewState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Preview> = $props();
</script>

{#snippet fallback({ title, meta, summary, text }: ThreadListPreviewState)}<span
    data-thread-list-preview="title">{title}</span
  >{#if meta}<span data-thread-list-preview="meta">{meta}</span>{/if}{#if summary.length}<span
      data-thread-list-preview="summary"
      >{#each summary as piece, index (index)}{#if index % 2}<code>{piece}</code
          >{:else}{piece}{/if}{/each}</span
    >{/if}{#if text}<span data-thread-list-preview="text">{text}</span>{/if}{/snippet}

<parts.Preview {...props} children={children ?? fallback} />
