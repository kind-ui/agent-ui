<!-- "Reply", or "Save" while editing, "Sending…" while waiting, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ComposerSubmit> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.ComposerSubmit {...props} children={children ?? fallback} />
