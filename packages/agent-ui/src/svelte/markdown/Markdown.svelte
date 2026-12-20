<!-- Renders `source` as it streams in, with code blocks and tables, and math and diagrams through `extensions`. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import MarkdownBlock from "./MarkdownBlock.svelte";
  import { parts } from "./parts.js";

  let props: ComponentProps<typeof parts.Root> & { children?: never } = $props();
</script>

<parts.Root {...props}>
  {#snippet children({ blocks, highlight, streaming, typeset, diagrams })}
    <!-- Keyed by place, not `block.key`, which changes with the streaming tail's text, so the tail updates in place. -->
    {#each blocks as block}
      <MarkdownBlock {block} {highlight} streaming={streaming && !block.final} {typeset} {diagrams} />
    {/each}
  {/snippet}
</parts.Root>
