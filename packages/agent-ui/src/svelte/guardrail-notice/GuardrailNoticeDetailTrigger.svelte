<!-- Shows and hides the detail. Reads "Why?" unless you pass a `children` snippet. Rendered only with a `detail`. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./index.js";

  let { children, ...props }: ComponentProps<typeof parts.DetailTrigger> = $props();
</script>

{#snippet why({ label }: { label: string })}{label}{/snippet}

<parts.DetailTrigger {...props} children={children ?? why} />
