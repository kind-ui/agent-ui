import {
  type ToolFrameApi,
  type ToolFrameOptions,
  type ToolFrameState,
  type ToolFrameToolCall,
  toolFramePrimitive,
} from "@kind-ui/agent-ui/core";
import type { ActionDetails } from "@ui-sdk/core";
import { createParts, type UiActionDetail, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";
import { defineConfirmation, type KindConfirmationElement, writeApproval } from "./confirmation.js";

const DEFAULT_PARTS = `<kind-tool-frame-surface><kind-tool-frame-toolbar><kind-tool-frame-zoom-out><button></button></kind-tool-frame-zoom-out><kind-tool-frame-zoom-reset><button></button></kind-tool-frame-zoom-reset><kind-tool-frame-zoom-in><button></button></kind-tool-frame-zoom-in><kind-tool-frame-full-screen><button></button></kind-tool-frame-full-screen></kind-tool-frame-toolbar><kind-tool-frame-view></kind-tool-frame-view><kind-tool-frame-status><p></p></kind-tool-frame-status><kind-tool-frame-reload><button>Reload</button></kind-tool-frame-reload><kind-tool-frame-approval><kind-confirmation></kind-confirmation></kind-tool-frame-approval></kind-tool-frame-surface>`;

const fill = (el: Element | null, text: string) => {
  if (el && el.textContent !== text) el.textContent = text;
};

/**
 * `<kind-tool-frame>` shows an MCP Apps view: set `resource` and `call` as properties. It fills in its frame, status,
 * Reload, Full screen with zoom and a `kind-confirmation` for the view's requests when it has no children. The `can-call-tools` and
 * `can-send-messages` attributes let the view ask, which fire `frametoolcall` and `framemessage` once a person approved:
 * call `event.detail.waitUntil(promise)` with the tool's result.
 */
export function defineToolFrame(): void {
  if (customElements.get("kind-tool-frame")) return;
  defineConfirmation();
  createParts(toolFramePrimitive, {
    root: {
      tag: "kind-tool-frame",
      kinds: { canCallTools: "boolean", canSendMessages: "boolean" },
      events: { onToolCall: "frametoolcall", onMessage: "framemessage" },
      // Without the attribute the callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => {
        const frame = el as KindToolFrameElement;
        return {
          ...(!frame.canCallTools && { onToolCall: undefined }),
          ...(!frame.canSendMessages && { onMessage: undefined }),
        };
      },
      api: ["reload"],
      render: (el, instance) => {
        if (!el.firstElementChild) el.innerHTML = DEFAULT_PARTS;
        const api = instance.api as ToolFrameApi;
        const draw = () => {
          const state = instance.get() as ToolFrameState;
          fill(el.querySelector("kind-tool-frame-status > p"), state.status);
          const approval = api.approvalState(state);
          const confirmation = el.querySelector<KindConfirmationElement>(
            "kind-tool-frame-approval > kind-confirmation",
          );
          if (approval && confirmation) writeApproval(confirmation, approval);
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    surface: "kind-tool-frame-surface",
    "full-screen": { tag: "kind-tool-frame-full-screen", target: wrappedButton, display: "contents" },
    "zoom-out": { tag: "kind-tool-frame-zoom-out", target: wrappedButton, display: "contents" },
    "zoom-reset": { tag: "kind-tool-frame-zoom-reset", target: wrappedButton, display: "contents" },
    "zoom-in": { tag: "kind-tool-frame-zoom-in", target: wrappedButton, display: "contents" },
    toolbar: "kind-tool-frame-toolbar",
    view: "kind-tool-frame-view",
    status: { tag: "kind-tool-frame-status", target: wrappedChild("p"), display: "contents" },
    reload: { tag: "kind-tool-frame-reload", target: wrappedButton, display: "contents" },
    approval: "kind-tool-frame-approval",
  });
}

export type KindToolFrameEvents = {
  frametoolcall: CustomEvent<
    { value: ToolFrameToolCall } & ActionDetails & Pick<UiActionDetail, "waitUntil">
  >;
  framemessage: CustomEvent<{ value: string } & ActionDetails & Pick<UiActionDetail, "waitUntil">>;
};

export interface KindToolFrameElement
  extends UiElement<KindToolFrameEvents>,
    AttributeProperties<typeof toolFramePrimitive, "api" | "resource" | "call"> {
  resource?: ToolFrameOptions["resource"];
  call?: ToolFrameOptions["call"];
  api: Pick<ToolFrameApi, "reload">;
  canCallTools: boolean;
  canSendMessages: boolean;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-tool-frame": KindToolFrameElement;
    "kind-tool-frame-surface": HTMLElement;
    "kind-tool-frame-full-screen": HTMLElement;
    "kind-tool-frame-zoom-out": HTMLElement;
    "kind-tool-frame-zoom-reset": HTMLElement;
    "kind-tool-frame-zoom-in": HTMLElement;
    "kind-tool-frame-toolbar": HTMLElement;
    "kind-tool-frame-view": HTMLElement;
    "kind-tool-frame-status": HTMLElement;
    "kind-tool-frame-reload": HTMLElement;
    "kind-tool-frame-approval": HTMLElement;
  }
}
