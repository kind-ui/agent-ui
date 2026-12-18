import { changeReviewPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(changeReviewPrimitive, {
  root: "div",
  list: "div",
  diff: "div",
  file: "div",
});
