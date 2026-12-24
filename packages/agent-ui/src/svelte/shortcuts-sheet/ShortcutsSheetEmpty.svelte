<!-- What the sheet says when nothing is listed, the `emptyText`, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Empty> = $props();
</script>

{#snippet words({ text }: { text: string })}{text}{/snippet}

<parts.Empty {...props} children={children ?? words} />
