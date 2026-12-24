import { readAloudPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(readAloudPrimitive, {
  root: "div",
  toggle: "button",
  bar: "div",
  pause: "button",
  speed: "button",
});
