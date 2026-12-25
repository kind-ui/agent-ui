<!-- Reads the text, or stops. "Read aloud", then "Stop reading", unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Toggle> = $props();
</script>

{#snippet words({ label }: { label: string })}{label}{/snippet}

<parts.Toggle {...props} children={children ?? words} />
