<script lang="ts">
  import type { MarkdownInlineCodeProps } from "../../../../../src/svelte/markdown/index.js";

  let { code }: MarkdownInlineCodeProps = $props();
</script>

<kbd>{code}</kbd>
