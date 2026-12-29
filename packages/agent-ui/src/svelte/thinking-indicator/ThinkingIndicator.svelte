<!--
  A polite status: three flowing dots, then its `label`, "Thinking…" by default. A `children` snippet, an icon of yours
  or `ThinkingIndicatorDots` and `ThinkingIndicatorLabel` among it, replaces these; the status keeps `label` as its name.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ThinkingIndicatorDots from "./ThinkingIndicatorDots.svelte";
  import ThinkingIndicatorLabel from "./ThinkingIndicatorLabel.svelte";

  let { children, ...props }: ComponentProps<typeof parts.Root> = $props();
</script>

{#snippet all()}<ThinkingIndicatorDots /><ThinkingIndicatorLabel />{/snippet}

<parts.Root {...props} children={children ?? all} />
