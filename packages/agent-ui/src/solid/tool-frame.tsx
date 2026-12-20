import { toolFramePrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { omit } from "solid-js";
import { Confirmation } from "./confirmation.js";

const parts = createParts(toolFramePrimitive, {
  root: "div",
  view: "div",
  status: "p",
  reload: "button",
  approval: "div",
});

export type ToolFrameProps = Omit<ComponentProps<typeof parts.Root>, "children">;

/**
 * An MCP Apps view for a tool call in a sandboxed frame, with its status while it loads or fails, and a Confirmation
 * for each tool call, message or link it asks for. To arrange the parts yourself, use `ToolFrameRoot`.
 */
export function ToolFrame(props: ToolFrameProps) {
  return (
    <parts.Root {...props}>
      <parts.View />
      <ToolFrameStatus />
      <ToolFrameReload />
      <ToolFrameApproval />
    </parts.Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const ToolFrameRoot = parts.Root;
export const ToolFrameView = parts.View;

export type ToolFrameStatusProps = ComponentProps<typeof parts.Status>;

/** Says the view is loading, didn't start or can't be shown, unless you pass children. */
export function ToolFrameStatus(props: ToolFrameStatusProps) {
  return (
    <parts.Status {...omit(props, "children")}>
      {props.children ?? ((state: { text: string }) => state.text)}
    </parts.Status>
  );
}

export type ToolFrameReloadProps = ComponentProps<typeof parts.Reload>;

/** "Reload", unless you pass children. Rendered once the view failed to start or left. */
export function ToolFrameReload(props: ToolFrameReloadProps) {
  return <parts.Reload {...omit(props, "children")}>{props.children ?? "Reload"}</parts.Reload>;
}

export type ToolFrameApprovalProps = ComponentProps<typeof parts.Approval>;

/** A Confirmation for the request the view is waiting on, then what was decided. Pass children to render it yourself. */
export function ToolFrameApproval(props: ToolFrameApprovalProps) {
  return (
    <parts.Approval {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <Confirmation
            approval={state.approval}
            label={state.label}
            approveLabel={state.approveLabel}
            onApprove={state.onApprove}
            onDeny={state.onDeny}
          />
        ))}
    </parts.Approval>
  );
}
