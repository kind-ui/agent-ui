<!-- "New since your last visit", unless you pass children. Shown only in the row of the message at `newSince`. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.NewSince> = $props();
</script>

{#snippet text()}New since your last visit{/snippet}

<parts.NewSince {...props} children={children ?? text} />
