<!-- The page's URL, unless you pass a `children` snippet. Rendered only with `src`. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Address> = $props();
</script>

{#snippet words({ text }: { text: string })}{text}{/snippet}

<parts.Address {...props} children={children ?? words} />
