<!-- The chosen option's `preview` as written, unless you pass children. Rendered once a chosen option has one. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.Preview> = $props();
</script>

<parts.Preview {...props}
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}{state.text}{/if}{/snippet}</parts.Preview>
