<!-- "Cancel", which closes the composer and drops what's written, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ComposerCancel> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.ComposerCancel {...props} children={children ?? fallback} />
