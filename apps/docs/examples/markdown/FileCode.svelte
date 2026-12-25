<script lang="ts">
  import type { MarkdownInlineCodeProps } from "@/components/ui/svelte/markdown/index.js";
  import { fileUrl } from "./file-url.js";

  let { code, linked }: MarkdownInlineCodeProps = $props();
  const url = $derived(linked ? undefined : fileUrl(code));
</script>

{#if url}<a href={url}><code>{code}</code></a>{:else}<code>{code}</code>{/if}
