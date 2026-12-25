<script lang="ts">
  import type { MarkdownLinkProps } from "../../../../../src/svelte/markdown/index.js";
  import { resolveReference } from "../../../shared/markdown.js";
  import { renders } from "./renders.js";

  let { href, source, title, text, children }: MarkdownLinkProps = $props();
  const to = $derived.by(() => {
    renders.push(source);
    return resolveReference(source) ?? href;
  });
</script>

{#if to}<a href={to} {title} data-text={text}>{@render children()}</a>{:else}<s>{@render children()}</s>{/if}
