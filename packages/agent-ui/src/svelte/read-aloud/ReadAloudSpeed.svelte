<!-- Steps through the speeds. The speed, like "1.5×", unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Speed> = $props();
</script>

{#snippet words({ text }: { text: string })}{text}{/snippet}

<parts.Speed {...props} children={children ?? words} />
