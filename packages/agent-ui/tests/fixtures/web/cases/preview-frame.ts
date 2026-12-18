import { definePreviewFrame } from "../../../../src/web/preview-frame.js";
import { PREVIEW_HTML } from "../../shared/sandbox-frames.js";

const place = (root: HTMLElement, set: (frame: HTMLElementTagNameMap["kind-preview-frame"]) => void) => {
  definePreviewFrame();
  const frame = document.createElement("kind-preview-frame");
  frame.id = "preview";
  frame.className = "m-4 w-[56rem] max-w-[calc(100vw-2rem)]";
  set(frame);
  root.append(frame);
};

export const cases = {
  html: (root: HTMLElement) =>
    place(root, (frame) => {
      frame.label = "Landing page";
      frame.html = PREVIEW_HTML;
    }),
  url: (root: HTMLElement, params: URLSearchParams) =>
    place(root, (frame) => {
      frame.src = params.get("src") ?? "";
    }),
  "same-origin": (root: HTMLElement) =>
    place(root, (frame) => {
      frame.src = "/";
    }),
  scheme: (root: HTMLElement) =>
    place(root, (frame) => {
      frame.src = "javascript:alert(1)";
    }),
};
