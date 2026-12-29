<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.TitleLink> = $props();
</script>

<parts.TitleLink {...props}>{#snippet children(state)}{#if content}{@render content(state)}{:else}Open{/if}{/snippet}</parts.TitleLink>
