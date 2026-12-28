<!--
  Renders `source` as it streams in, with code blocks, tables and details, math and diagrams through `extensions`, and
  your own links, images and code through `components`.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import type { MarkdownComponents } from "./index.js";
  import MarkdownBlock from "./MarkdownBlock.svelte";
  import { parts } from "./parts.js";

  let props: ComponentProps<typeof parts.Root> & { components?: MarkdownComponents; children?: never } =
    $props();
</script>

<parts.Root {...props}>
  {#snippet children({ blocks, highlight, streaming, typeset, diagrams, components, codeLabel, tableLabel })}
    <!-- Keyed by place, not `block.key`, which changes with the streaming tail's text, so the tail updates in place. -->
    {#each blocks as block}
      <MarkdownBlock
        {block}
        {highlight}
        streaming={streaming && !block.final}
        {typeset}
        {diagrams}
        components={components as MarkdownComponents}
        {codeLabel}
        {tableLabel}
      />
    {/each}
  {/snippet}
</parts.Root>
