<!-- An icon: an image URL, an `SvgIcon` such as a model's mark, or a snippet such as an inline `svg`. -->
<script lang="ts">
  import { isSvgIcon, type SvgIcon, svgIconBody } from "@kind-ui/agent-ui/core";
  import type { Snippet } from "svelte";

  let { icon }: { icon: string | SvgIcon | Snippet } = $props();
  // Each copy prefixes its ids, so a copy in a closed menu never paints another's gradients.
  const id = $props.id();
  const prefix = id.replace(/[^\w-]/g, "");
</script>

{#if typeof icon === "string"}<img src={icon} alt="" />{:else if isSvgIcon(icon)}<svg
    viewBox="0 0 {icon.width} {icon.height}"
    fill="currentColor"
    aria-hidden="true">{@html svgIconBody(icon, prefix)}</svg
  >{:else}{@render icon()}{/if}
