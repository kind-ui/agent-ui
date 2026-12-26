<!-- The thread's title, comments, error, Reply and Resolve, unless you pass children. -->
<script lang="ts">
  import type { DiffThreadView } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import DiffThreadComments from "./DiffThreadComments.svelte";
  import DiffThreadReply from "./DiffThreadReply.svelte";
  import DiffThreadResolve from "./DiffThreadResolve.svelte";
  import DiffThreadToggle from "./DiffThreadToggle.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ThreadCell> = $props();
</script>

{#snippet fallback({ thread }: { thread: DiffThreadView | undefined })}<DiffThreadToggle /><DiffThreadComments
  />{#if thread?.error}<span data-diff-error="">{thread.error}</span>{/if}<span data-diff-thread-actions=""
    ><DiffThreadReply /><DiffThreadResolve /></span
  >{/snippet}

<parts.ThreadCell {...props} children={children ?? fallback} />
