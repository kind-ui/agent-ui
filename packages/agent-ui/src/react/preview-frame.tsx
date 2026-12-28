"use client";

import { PREVIEW_VIEWPORTS, previewFramePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";

const parts = createParts(previewFramePrimitive, {
  root: "div",
  surface: "div",
  toolbar: "div",
  address: "span",
  viewport: "button",
  reload: "button",
  open: "a",
  copy: "button",
  stage: "div",
  view: "div",
  status: "p",
  "full-screen": "button",
  "zoom-out": "button",
  "zoom-reset": "button",
  "zoom-in": "button",
});

export type PreviewFrameProps = Omit<ComponentProps<typeof parts.Root>, "children">;

/**
 * A page or generated HTML in a sandboxed frame, under a toolbar with its address, the widths it shows at, Reload,
 * Open in new tab, Copy URL and Full screen, which shows it over the window with zoom. To arrange the parts yourself,
 * use `PreviewFrameRoot` with a `PreviewFrameSurface` around the rest.
 */
export function PreviewFrame(props: PreviewFrameProps) {
  return (
    <parts.Root {...props}>
      <parts.Surface>
        <parts.Toolbar>
          <PreviewFrameAddress />
          {PREVIEW_VIEWPORTS.map(({ value }) => (
            <parts.Viewport key={value} value={value} />
          ))}
          <parts.ZoomOut />
          <parts.ZoomReset />
          <parts.ZoomIn />
          <parts.Reload />
          <parts.Open />
          <parts.Copy />
          <parts.FullScreen />
        </parts.Toolbar>
        <parts.Stage>
          <parts.View />
          <PreviewFrameStatus />
        </parts.Stage>
      </parts.Surface>
    </parts.Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const PreviewFrameRoot = parts.Root;
export const PreviewFrameSurface = parts.Surface;
export const PreviewFrameToolbar = parts.Toolbar;
export const PreviewFrameFullScreen = parts.FullScreen;
export const PreviewFrameZoomOut = parts.ZoomOut;
export const PreviewFrameZoomReset = parts.ZoomReset;
export const PreviewFrameZoomIn = parts.ZoomIn;
export const PreviewFrameViewport = parts.Viewport;
export const PreviewFrameReload = parts.Reload;
export const PreviewFrameOpen = parts.Open;
export const PreviewFrameCopy = parts.Copy;
export const PreviewFrameStage = parts.Stage;
export const PreviewFrameView = parts.View;

export type PreviewFrameAddressProps = ComponentProps<typeof parts.Address>;
const DEFAULT_PREVIEW_FRAME_ADDRESS_CHILDREN: PreviewFrameAddressProps["children"] = ({ text }) => text;

/** The page's URL, unless you pass children. Rendered only with `src`. */
export function PreviewFrameAddress({
  children = DEFAULT_PREVIEW_FRAME_ADDRESS_CHILDREN,
  ...props
}: PreviewFrameAddressProps) {
  return <parts.Address {...props}>{children}</parts.Address>;
}

export type PreviewFrameStatusProps = ComponentProps<typeof parts.Status>;
const DEFAULT_PREVIEW_FRAME_STATUS_CHILDREN: PreviewFrameStatusProps["children"] = ({ text }) => text;

/** Says the page is loading, didn't load or can't be shown, unless you pass children. */
export function PreviewFrameStatus({
  children = DEFAULT_PREVIEW_FRAME_STATUS_CHILDREN,
  ...props
}: PreviewFrameStatusProps) {
  return <parts.Status {...props}>{children}</parts.Status>;
}
