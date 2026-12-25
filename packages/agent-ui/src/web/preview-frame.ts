import {
  PREVIEW_VIEWPORTS,
  type PreviewFrameApi,
  type PreviewFrameOptions,
  previewFramePrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, wrappedButton, wrappedChild } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";

const VIEWPORTS = PREVIEW_VIEWPORTS.map(
  ({ value }) =>
    `<kind-preview-frame-viewport value="${value}"><button></button></kind-preview-frame-viewport>`,
).join("");

const DEFAULT_PARTS = `<kind-preview-frame-surface><kind-preview-frame-toolbar><kind-preview-frame-address></kind-preview-frame-address>${VIEWPORTS}<kind-preview-frame-zoom-out><button></button></kind-preview-frame-zoom-out><kind-preview-frame-zoom-reset><button></button></kind-preview-frame-zoom-reset><kind-preview-frame-zoom-in><button></button></kind-preview-frame-zoom-in><kind-preview-frame-reload><button></button></kind-preview-frame-reload><kind-preview-frame-open><a></a></kind-preview-frame-open><kind-preview-frame-copy><button></button></kind-preview-frame-copy><kind-preview-frame-full-screen><button></button></kind-preview-frame-full-screen></kind-preview-frame-toolbar><kind-preview-frame-stage><kind-preview-frame-view></kind-preview-frame-view><kind-preview-frame-status><p></p></kind-preview-frame-status></kind-preview-frame-stage></kind-preview-frame-surface>`;

const fill = (el: Element | null, text: string) => {
  if (el && el.textContent !== text) el.textContent = text;
};

/**
 * `<kind-preview-frame src="…">` (or with `html` as a property) fills in its toolbar, frame and status when it has
 * no children, and writes its address and status words. `csp` is a property.
 */
export function definePreviewFrame(): void {
  if (customElements.get("kind-preview-frame")) return;
  createParts(previewFramePrimitive, {
    root: {
      tag: "kind-preview-frame",
      api: ["reload", "setViewport"],
      render: (el, instance) => {
        if (!el.firstElementChild) el.innerHTML = DEFAULT_PARTS;
        const draw = () => {
          const { url, status } = instance.get();
          fill(el.querySelector("kind-preview-frame-address"), url ?? "");
          fill(el.querySelector("kind-preview-frame-status > p"), status);
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    surface: "kind-preview-frame-surface",
    "full-screen": { tag: "kind-preview-frame-full-screen", target: wrappedButton, display: "contents" },
    "zoom-out": { tag: "kind-preview-frame-zoom-out", target: wrappedButton, display: "contents" },
    "zoom-reset": { tag: "kind-preview-frame-zoom-reset", target: wrappedButton, display: "contents" },
    "zoom-in": { tag: "kind-preview-frame-zoom-in", target: wrappedButton, display: "contents" },
    toolbar: "kind-preview-frame-toolbar",
    address: "kind-preview-frame-address",
    viewport: { tag: "kind-preview-frame-viewport", target: wrappedButton, display: "contents" },
    reload: { tag: "kind-preview-frame-reload", target: wrappedButton, display: "contents" },
    open: { tag: "kind-preview-frame-open", target: wrappedChild("a"), display: "contents" },
    copy: { tag: "kind-preview-frame-copy", target: wrappedButton, display: "contents" },
    stage: "kind-preview-frame-stage",
    view: "kind-preview-frame-view",
    status: { tag: "kind-preview-frame-status", target: wrappedChild("p"), display: "contents" },
  });
}

export interface KindPreviewFrameElement
  extends UiElement<Record<never, never>>,
    AttributeProperties<typeof previewFramePrimitive, "api" | "csp"> {
  csp?: PreviewFrameOptions["csp"];
  api: Pick<PreviewFrameApi, "reload" | "setViewport">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-preview-frame": KindPreviewFrameElement;
    "kind-preview-frame-surface": HTMLElement;
    "kind-preview-frame-full-screen": HTMLElement;
    "kind-preview-frame-zoom-out": HTMLElement;
    "kind-preview-frame-zoom-reset": HTMLElement;
    "kind-preview-frame-zoom-in": HTMLElement;
    "kind-preview-frame-toolbar": HTMLElement;
    "kind-preview-frame-address": HTMLElement;
    "kind-preview-frame-viewport": HTMLElement;
    "kind-preview-frame-reload": HTMLElement;
    "kind-preview-frame-open": HTMLElement;
    "kind-preview-frame-copy": HTMLElement;
    "kind-preview-frame-stage": HTMLElement;
    "kind-preview-frame-view": HTMLElement;
    "kind-preview-frame-status": HTMLElement;
  }
}
