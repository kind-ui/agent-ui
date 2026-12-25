<script lang="ts">
  import { CodeBlock } from "../../../../../src/svelte/code-block/index.js";
  import type { MarkdownCodeProps } from "../../../../../src/svelte/markdown/index.js";

  let { meta, ...code }: MarkdownCodeProps = $props();
</script>

<figure><figcaption>{meta}</figcaption><CodeBlock aria-label="Code" {...code} /></figure>
