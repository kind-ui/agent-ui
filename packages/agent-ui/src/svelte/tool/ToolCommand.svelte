<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.Command> = $props();
</script>

<parts.Command {...props}>{#snippet children(state)}{#if content}{@render content(state)}{:else}{state.command}{/if}{/snippet}</parts.Command>
