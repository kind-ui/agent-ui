<!-- The fact's `hint`, unless you pass children. Rendered only with a `hint`. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Hint> = $props();
</script>

{#snippet fallback({ hint }: { hint: string })}{hint}{/snippet}

<parts.Hint {...props} children={children ?? fallback} />
