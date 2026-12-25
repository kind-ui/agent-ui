import type { ComponentProps } from "svelte";
import { parts } from "./parts.js";
import ToolFrame from "./ToolFrame.svelte";
import ToolFrameApproval from "./ToolFrameApproval.svelte";
import ToolFrameReload from "./ToolFrameReload.svelte";
import ToolFrameStatus from "./ToolFrameStatus.svelte";

/** The bare root, for arranging the parts yourself. */
export const ToolFrameRoot = parts.Root;
export const ToolFrameSurface = parts.Surface;
export const ToolFrameFullScreen = parts.FullScreen;
export const ToolFrameZoomOut = parts.ZoomOut;
export const ToolFrameZoomReset = parts.ZoomReset;
export const ToolFrameZoomIn = parts.ZoomIn;
export const ToolFrameToolbar = parts.Toolbar;
export const ToolFrameView = parts.View;

export { ToolFrame, ToolFrameApproval, ToolFrameReload, ToolFrameStatus };
export type ToolFrameProps = ComponentProps<typeof ToolFrame>;
export type ToolFrameStatusProps = ComponentProps<typeof ToolFrameStatus>;
export type ToolFrameReloadProps = ComponentProps<typeof ToolFrameReload>;
export type ToolFrameApprovalProps = ComponentProps<typeof ToolFrameApproval>;
