<!--
  A page or generated HTML in a sandboxed frame, under a toolbar with its address, the widths it shows at, Reload,
  Open in new tab and Copy URL. To arrange the parts yourself, use `PreviewFrameRoot`.
-->
<script lang="ts">
  import { PREVIEW_VIEWPORTS } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import PreviewFrameAddress from "./PreviewFrameAddress.svelte";
  import PreviewFrameStatus from "./PreviewFrameStatus.svelte";
  import { parts } from "./parts.js";

  type RootProps = ComponentProps<typeof parts.Root>;
  let props: { [K in keyof RootProps as K extends "children" ? never : K]: RootProps[K] } = $props();
</script>

<parts.Root {...props}
  ><parts.Toolbar
    ><PreviewFrameAddress />{#each PREVIEW_VIEWPORTS as viewport (viewport.value)}<parts.Viewport
        value={viewport.value}
      />{/each}<parts.Reload /><parts.Open /><parts.Copy /></parts.Toolbar
  ><parts.Stage><parts.View /><PreviewFrameStatus /></parts.Stage></parts.Root
>
