<!-- Secondary text shown beneath the title, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.Detail> = $props();
</script>

<parts.Detail {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}{state.text}{/if}{/snippet}</parts.Detail>
