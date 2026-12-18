<!-- Review, which shows or folds the files, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Trigger> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.Trigger {...props} children={children ?? fallback} />
