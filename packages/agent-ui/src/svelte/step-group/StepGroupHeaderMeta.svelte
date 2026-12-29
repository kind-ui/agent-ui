<!-- "3 of 5", "1 waiting" or the duration, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { header } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof header.Meta> = $props();
</script>

<header.Meta {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}{state.meta}{/if}{/snippet}</header.Meta>
