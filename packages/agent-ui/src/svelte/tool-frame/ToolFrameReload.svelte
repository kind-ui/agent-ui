<!-- "Reload", unless you pass a `children` snippet. Rendered once the view failed to start or left. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Reload> = $props();
</script>

{#snippet label()}Reload{/snippet}

<parts.Reload {...props} children={children ?? label} />
