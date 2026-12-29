<!-- "Resolve" or "Reopen", while `onResolve` is set, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Resolve> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.Resolve {...props} children={children ?? fallback} />
