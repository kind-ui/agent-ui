<!-- "Reply", which opens the reply box, while `onReply` is set, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Reply> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.Reply {...props} children={children ?? fallback} />
