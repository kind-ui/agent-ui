<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.CommandToggle> = $props();
</script>

<parts.CommandToggle {...props}>{#snippet children(state)}{#if content}{@render content(state)}{:else}{state.label}{/if}{/snippet}</parts.CommandToggle>
