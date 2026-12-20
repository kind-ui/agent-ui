import { toolFramePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(toolFramePrimitive, {
  root: "div",
  view: "div",
  status: "p",
  reload: "button",
  approval: "div",
});
