<!-- The latest `progress`, unless you pass children. Rendered until the subagent completes. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.Progress> = $props();
</script>

<parts.Progress {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}{state.progress}{/if}{/snippet}</parts.Progress
>
