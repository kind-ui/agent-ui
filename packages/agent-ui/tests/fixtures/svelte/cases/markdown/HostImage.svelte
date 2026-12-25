<script lang="ts">
  import type { MarkdownImageProps } from "../../../../../src/svelte/markdown/index.js";
  import { renders } from "./renders.js";

  let { src, alt, title, linked }: MarkdownImageProps = $props();
  const shown = $derived.by(() => {
    renders.push(alt);
    return alt;
  });
</script>

{#snippet image()}<img {src} alt={shown} {title} />{/snippet}

{#if linked}{@render image()}{:else}<button type="button">{@render image()}</button>{/if}
