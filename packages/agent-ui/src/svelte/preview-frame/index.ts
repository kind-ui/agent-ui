import type { ComponentProps } from "svelte";
import PreviewFrame from "./PreviewFrame.svelte";
import PreviewFrameAddress from "./PreviewFrameAddress.svelte";
import PreviewFrameStatus from "./PreviewFrameStatus.svelte";
import { parts } from "./parts.js";

/** The bare root, for arranging the parts yourself. */
export const PreviewFrameRoot = parts.Root;
export const PreviewFrameSurface = parts.Surface;
export const PreviewFrameFullScreen = parts.FullScreen;
export const PreviewFrameZoomOut = parts.ZoomOut;
export const PreviewFrameZoomReset = parts.ZoomReset;
export const PreviewFrameZoomIn = parts.ZoomIn;
export const PreviewFrameToolbar = parts.Toolbar;
export const PreviewFrameViewport = parts.Viewport;
export const PreviewFrameReload = parts.Reload;
export const PreviewFrameOpen = parts.Open;
export const PreviewFrameCopy = parts.Copy;
export const PreviewFrameStage = parts.Stage;
export const PreviewFrameView = parts.View;

export { PreviewFrame, PreviewFrameAddress, PreviewFrameStatus };
export type PreviewFrameProps = ComponentProps<typeof PreviewFrame>;
export type PreviewFrameAddressProps = ComponentProps<typeof PreviewFrameAddress>;
export type PreviewFrameStatusProps = ComponentProps<typeof PreviewFrameStatus>;
