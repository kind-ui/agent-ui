<!-- "Couldn't resolve", after a resolve or reopen failed, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Error> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.Error {...props} children={children ?? fallback} />
