<!--
  A Read aloud button that reads `text` through the `speech` you pass, and, while it reads, Pause and the speed. Any
  `children` replace the button and the bar.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ReadAloudBar from "./ReadAloudBar.svelte";
  import ReadAloudToggle from "./ReadAloudToggle.svelte";

  type RootProps = ComponentProps<typeof parts.Root>;

  let { rate = $bindable(), children: content, ...props }: RootProps = $props();
</script>

<parts.Root bind:rate {...props}>
  {#snippet children(state: Parameters<NonNullable<RootProps["children"]>>[0])}
    {#if content}{@render content(state)}{:else}<ReadAloudToggle /><ReadAloudBar />{/if}
  {/snippet}
</parts.Root>
