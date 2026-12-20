"use client";

import { PREVIEW_VIEWPORTS, previewFramePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";

const parts = createParts(previewFramePrimitive, {
  root: "div",
  toolbar: "div",
  address: "span",
  viewport: "button",
  reload: "button",
  open: "a",
  copy: "button",
  stage: "div",
  view: "div",
  status: "p",
});

export type PreviewFrameProps = Omit<ComponentProps<typeof parts.Root>, "children">;

/**
 * A page or generated HTML in a sandboxed frame, under a toolbar with its address, the widths it shows at, Reload,
 * Open in new tab and Copy URL. To arrange the parts yourself, use `PreviewFrameRoot`.
 */
export function PreviewFrame(props: PreviewFrameProps) {
  return (
    <parts.Root {...props}>
      <parts.Toolbar>
        <PreviewFrameAddress />
        {PREVIEW_VIEWPORTS.map(({ value }) => (
          <parts.Viewport key={value} value={value} />
        ))}
        <parts.Reload />
        <parts.Open />
        <parts.Copy />
      </parts.Toolbar>
      <parts.Stage>
        <parts.View />
        <PreviewFrameStatus />
      </parts.Stage>
    </parts.Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const PreviewFrameRoot = parts.Root;
export const PreviewFrameToolbar = parts.Toolbar;
export const PreviewFrameViewport = parts.Viewport;
export const PreviewFrameReload = parts.Reload;
export const PreviewFrameOpen = parts.Open;
export const PreviewFrameCopy = parts.Copy;
export const PreviewFrameStage = parts.Stage;
export const PreviewFrameView = parts.View;

export type PreviewFrameAddressProps = ComponentProps<typeof parts.Address>;

/** The page's URL, unless you pass children. Rendered only with `src`. */
export function PreviewFrameAddress({ children = ({ text }) => text, ...props }: PreviewFrameAddressProps) {
  return <parts.Address {...props}>{children}</parts.Address>;
}

export type PreviewFrameStatusProps = ComponentProps<typeof parts.Status>;

/** Says the page is loading, didn't load or can't be shown, unless you pass children. */
export function PreviewFrameStatus({ children = ({ text }) => text, ...props }: PreviewFrameStatusProps) {
  return <parts.Status {...props}>{children}</parts.Status>;
}
