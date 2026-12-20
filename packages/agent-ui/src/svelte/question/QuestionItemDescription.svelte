<!-- The question's `description`, unless you pass children. Rendered only while it has one. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ItemDescription> = $props();
</script>

{#snippet defaultLabel({ label }: { label: string })}{label}{/snippet}

<parts.ItemDescription {...props} children={children ?? defaultLabel} />
