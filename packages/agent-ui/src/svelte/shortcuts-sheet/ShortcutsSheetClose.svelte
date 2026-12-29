<!-- Closes the sheet and returns focus to the trigger. "Done" (`labels.done`), unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Close> = $props();
</script>

{#snippet fallback({ label }: { label: string })}{label}{/snippet}

<parts.Close {...props} children={children ?? fallback} />
