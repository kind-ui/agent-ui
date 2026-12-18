<!-- Says the view is loading, didn't start or can't be shown, unless you pass a `children` snippet. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Status> = $props();
</script>

{#snippet words({ text }: { text: string })}{text}{/snippet}

<parts.Status {...props} children={children ?? words} />
