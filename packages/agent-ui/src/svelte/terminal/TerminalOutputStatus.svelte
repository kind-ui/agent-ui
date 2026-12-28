<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.OutputStatus> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.OutputStatus {...props} children={children ?? fallback} />
