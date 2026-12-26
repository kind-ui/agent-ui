<!-- "Reply", unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.ThreadReply> = $props();
</script>

{#snippet fallback({ text }: { text: string })}{text}{/snippet}

<parts.ThreadReply {...props} children={children ?? fallback} />
