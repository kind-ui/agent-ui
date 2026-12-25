<!-- Pauses, or goes on. "Pause", then "Resume", unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Pause> = $props();
</script>

{#snippet words({ label }: { label: string })}{label}{/snippet}

<parts.Pause {...props} children={children ?? words} />
