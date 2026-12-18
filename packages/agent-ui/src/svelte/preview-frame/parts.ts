import { previewFramePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(previewFramePrimitive, {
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
