import { toolFramePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(toolFramePrimitive, {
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
