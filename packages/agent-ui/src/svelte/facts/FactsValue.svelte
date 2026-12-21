<!-- The fact's `value`, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Value> = $props();
</script>

{#snippet fallback({ value }: { value: string })}{value}{/snippet}

<parts.Value {...props} children={children ?? fallback} />
