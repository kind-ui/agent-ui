<script lang="ts">
  import type { MarkdownInlineCodeProps } from "../../../../../src/svelte/markdown/index.js";
  import { resolveReference } from "../../../shared/markdown.js";

  let { code, linked }: MarkdownInlineCodeProps = $props();
  const to = $derived(linked ? undefined : resolveReference(code));
</script>

{#if to}<a href={to}><code>{code}</code></a>{:else}<code>{code}</code>{/if}
