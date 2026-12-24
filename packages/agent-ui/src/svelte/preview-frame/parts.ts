import { previewFramePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(previewFramePrimitive, {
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
