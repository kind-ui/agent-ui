import { PREVIEW_VIEWPORTS, previewFramePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h } from "vue";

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

/** The page's URL, unless you fill the default slot. Rendered only with `src`. */
export const PreviewFrameAddress = defineComponent({
  name: "PreviewFrameAddress",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Address, attrs, {
        ...slots,
        default: slots.default ?? (({ state }: { state: { text: string } }) => state.text),
      });
  },
}) as unknown as typeof parts.Address;

/** Says the page is loading, didn't load or can't be shown, unless you fill the default slot. */
export const PreviewFrameStatus = defineComponent({
  name: "PreviewFrameStatus",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Status, attrs, {
        ...slots,
        default: slots.default ?? (({ state }: { state: { text: string } }) => state.text),
      });
  },
}) as unknown as typeof parts.Status;

/**
 * A page or generated HTML in a sandboxed frame, under a toolbar with its address, the widths it shows at, Reload,
 * Open in new tab, Copy URL and Full screen, which shows it over the window with zoom. To arrange the parts yourself,
 * use `PreviewFrameRoot` with a `PreviewFrameSurface` around the rest.
 */
export const PreviewFrame = defineComponent({
  name: "PreviewFrame",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Root, attrs, {
        render: slots.render,
        default: () =>
          h(parts.Surface, null, () => [
            h(parts.Toolbar, null, () => [
              h(PreviewFrameAddress),
              ...PREVIEW_VIEWPORTS.map(({ value }) => h(parts.Viewport, { key: value, value })),
              h(parts.ZoomOut),
              h(parts.ZoomReset),
              h(parts.ZoomIn),
              h(parts.Reload),
              h(parts.Open),
              h(parts.Copy),
              h(parts.FullScreen),
            ]),
            h(parts.Stage, null, () => [h(parts.View), h(PreviewFrameStatus)]),
          ]),
      });
  },
}) as unknown as typeof parts.Root;
