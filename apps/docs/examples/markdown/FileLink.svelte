<script lang="ts">
  import type { MarkdownLinkProps } from "@/components/ui/svelte/markdown/index.js";
  import { fileUrl } from "./file-url.js";

  let { href, source, children }: MarkdownLinkProps = $props();
</script>

<a href={fileUrl(source) ?? href}>{@render children()}</a>
