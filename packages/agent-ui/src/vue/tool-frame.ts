import { type ToolFrameApprovalState, toolFramePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h } from "vue";
import { Confirmation } from "./confirmation.js";

const parts = createParts(toolFramePrimitive, {
  root: "div",
  surface: "div",
  toolbar: "div",
  "full-screen": "button",
  "zoom-out": "button",
  "zoom-reset": "button",
  "zoom-in": "button",
  view: "div",
  status: "p",
  reload: "button",
  approval: "div",
});

/** The bare root, for arranging the parts yourself. */
export const ToolFrameRoot = parts.Root;
export const ToolFrameSurface = parts.Surface;
export const ToolFrameToolbar = parts.Toolbar;
export const ToolFrameFullScreen = parts.FullScreen;
export const ToolFrameZoomOut = parts.ZoomOut;
export const ToolFrameZoomReset = parts.ZoomReset;
export const ToolFrameZoomIn = parts.ZoomIn;
export const ToolFrameView = parts.View;

/** Says the view is loading, didn't start or can't be shown, unless you fill the default slot. */
export const ToolFrameStatus = defineComponent({
  name: "ToolFrameStatus",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Status, attrs, {
        ...slots,
        default: slots.default ?? (({ state }: { state: { text: string } }) => state.text),
      });
  },
}) as unknown as typeof parts.Status;

/** "Reload", unless you fill the default slot. Rendered once the view failed to start or left. */
export const ToolFrameReload = defineComponent({
  name: "ToolFrameReload",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () => h(parts.Reload, attrs, { ...slots, default: slots.default ?? (() => "Reload") });
  },
}) as unknown as typeof parts.Reload;

/** A Confirmation for the request the view is waiting on, then what was decided. Fill the slot to render it yourself. */
// Slot state is a proxy with no keys of its own, so the Confirmation's props are read one by one.
export const ToolFrameApproval = defineComponent({
  name: "ToolFrameApproval",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Approval, attrs, {
        ...slots,
        default:
          slots.default ??
          (({ state }: { state: ToolFrameApprovalState }) =>
            h(Confirmation, {
              approval: state.approval,
              label: state.label,
              approveLabel: state.approveLabel,
              onApprove: state.onApprove,
              onDeny: state.onDeny,
            })),
      });
  },
}) as unknown as typeof parts.Approval;

/**
 * An MCP Apps view for a tool call in a sandboxed frame, with its status while it loads or fails, Full screen, which
 * shows it over the window with zoom, and a Confirmation for each tool call, message or link it asks for. To arrange
 * the parts yourself, use `ToolFrameRoot` with a `ToolFrameSurface` around the rest.
 */
export const ToolFrame = defineComponent({
  name: "ToolFrame",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Root, attrs, {
        render: slots.render,
        default: () =>
          h(parts.Surface, null, () => [
            h(parts.Toolbar, null, () => [
              h(parts.ZoomOut),
              h(parts.ZoomReset),
              h(parts.ZoomIn),
              h(parts.FullScreen),
            ]),
            h(parts.View),
            h(ToolFrameStatus),
            h(ToolFrameReload),
            h(ToolFrameApproval),
          ]),
      });
  },
}) as unknown as typeof parts.Root;
