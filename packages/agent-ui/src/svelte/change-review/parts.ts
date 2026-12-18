import { changeReviewPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(changeReviewPrimitive, {
  root: "div",
  header: "div",
  title: "div",
  counts: "span",
  trigger: "button",
  body: "div",
  list: "div",
  diff: "div",
  file: "div",
});
