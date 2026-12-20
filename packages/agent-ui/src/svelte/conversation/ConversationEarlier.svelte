<!--
  At the top while `onLoadEarlier` is set: "Loading earlier messages" while it loads, "Beginning of conversation" once
  `hasEarlier` is `false`, unless you pass children. Always its own height, so its words changing moves nothing.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Earlier> = $props();
</script>

{#snippet text({ label }: { label: string })}{label}{/snippet}

<parts.Earlier {...props} children={children ?? text} />
