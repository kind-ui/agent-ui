<!--
  A data row's icon and text, the label over an optional description, then its trailing `meta`, as menus built on
  `menuBase` draw them.
-->
<script lang="ts">
  import type { SvgIcon } from "@kind-ui/agent-ui/core";
  import type { Snippet } from "svelte";
  import { KindMenuItemIcon } from "./index.js";
  import KindIcon from "./KindIcon.svelte";

  let {
    icon,
    badge,
    label,
    description,
    meta,
    metaLabel,
  }: {
    /** An image URL, an `SvgIcon` such as a model's mark, or a snippet such as an inline `svg`. */
    icon?: string | SvgIcon | Snippet | undefined;
    badge?: string | undefined;
    label: string;
    description?: string | undefined;
    /** Trailing text, like a model's cost. */
    meta?: string | undefined;
    /** What screen readers hear in place of `meta`. */
    metaLabel?: string | undefined;
  } = $props();
</script>

{#if icon !== undefined}
  <KindMenuItemIcon><KindIcon {icon} /></KindMenuItemIcon>
{/if}{#if badge}<span data-kind-badge="" data-model-control-harness="">{badge}</span>{/if}<span data-menu-text=""
><span>{label}</span>{#if description}<span data-menu-description="">{description}</span>{/if}</span
>{#if meta}<span data-menu-meta="" aria-hidden={metaLabel ? "true" : undefined}>{meta}</span
  >{/if}{#if meta && metaLabel}<span data-menu-meta-label="">{metaLabel}</span>{/if}
