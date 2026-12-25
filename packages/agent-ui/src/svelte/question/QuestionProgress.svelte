<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Progress> = $props();
</script>

{#snippet defaultLabel({ label }: { label: string })}{label}{/snippet}

<parts.Progress {...props} children={children ?? defaultLabel} />
