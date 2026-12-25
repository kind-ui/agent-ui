<!--
  An MCP Apps view for a tool call in a sandboxed frame, with its status while it loads or fails, Full screen, which
  shows it over the window with zoom, and a Confirmation for each tool call, message or link it asks for. To arrange
  the parts yourself, use `ToolFrameRoot` with a `ToolFrameSurface` around the rest.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ToolFrameApproval from "./ToolFrameApproval.svelte";
  import ToolFrameReload from "./ToolFrameReload.svelte";
  import ToolFrameStatus from "./ToolFrameStatus.svelte";

  type RootProps = ComponentProps<typeof parts.Root>;
  let props: { [K in keyof RootProps as K extends "children" ? never : K]: RootProps[K] } = $props();
</script>

<parts.Root {...props}
  ><parts.Surface
    ><parts.Toolbar
      ><parts.ZoomOut /><parts.ZoomReset /><parts.ZoomIn /><parts.FullScreen /></parts.Toolbar
    ><parts.View /><ToolFrameStatus /><ToolFrameReload /><ToolFrameApproval /></parts.Surface
  ></parts.Root
>
