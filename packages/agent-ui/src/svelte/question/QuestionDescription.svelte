<!-- The `description` above the questions, unless you pass children. Rendered only while it's set. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Description> = $props();
</script>

{#snippet defaultLabel({ label }: { label: string })}{label}{/snippet}

<parts.Description {...props} children={children ?? defaultLabel} />
