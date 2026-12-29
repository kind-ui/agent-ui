<!-- Reply and Resolve, while it's open, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ReviewThreadReply from "./ReviewThreadReply.svelte";
  import ReviewThreadResolve from "./ReviewThreadResolve.svelte";

  let { children, ...props }: ComponentProps<typeof parts.Actions> = $props();
</script>

{#snippet fallback()}<ReviewThreadReply /><ReviewThreadResolve />{/snippet}

<parts.Actions {...props} children={children ?? fallback} />
