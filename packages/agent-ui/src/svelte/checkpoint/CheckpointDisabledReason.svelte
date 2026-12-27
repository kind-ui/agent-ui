<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.DisabledReason> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.DisabledReason {...props} children={children ?? fallback} />
