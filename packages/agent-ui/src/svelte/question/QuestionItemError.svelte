<!-- Why the answer doesn't fit, like "Enter an email address", unless you pass children. Rendered only then. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ItemError> = $props();
</script>

{#snippet defaultLabel({ label }: { label: string })}{label}{/snippet}

<parts.ItemError {...props} children={children ?? defaultLabel} />
