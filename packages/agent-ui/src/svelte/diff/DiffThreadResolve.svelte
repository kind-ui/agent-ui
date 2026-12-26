<!-- "Resolve" or "Reopen", unless you pass children. Present while `onResolve` is set. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ThreadResolve> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.ThreadResolve {...props} children={children ?? fallback} />
