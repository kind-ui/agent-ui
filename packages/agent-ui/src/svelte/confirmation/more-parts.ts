import { confirmationMorePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const moreParts = createParts(confirmationMorePrimitive, {
  root: "div",
  trigger: "span",
  content: "div",
});
