<!-- The three flowing dots, unless you pass a `children` snippet. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Dots> = $props();
</script>

{#snippet dots()}<parts.Dot /><parts.Dot /><parts.Dot />{/snippet}

<parts.Dots {...props} children={children ?? dots} />
