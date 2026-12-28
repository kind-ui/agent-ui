<!-- Calls `onOpen`. Reads "Open" unless you pass children. Rendered only with `onOpen` and no `href`. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Open> = $props();
</script>

{#snippet fallback()}Open{/snippet}

<parts.Open {...props} children={children ?? fallback} />
