<!-- A key or a shortcut, like `keys="mod+k"`, as this platform writes it (`⌘K` or `Ctrl+K`), unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Root> = $props();
</script>

{#snippet words({ text }: { text: string })}{text}{/snippet}

<parts.Root {...props} children={children ?? words} />
