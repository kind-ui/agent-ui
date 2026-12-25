import {
  markdownDetailsPrimitive,
  markdownMathPrimitive,
  markdownViewPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(markdownViewPrimitive, { root: "div" });
export const math = createParts(markdownMathPrimitive, { root: "span" });
export const details = createParts(markdownDetailsPrimitive, {
  root: "div",
  trigger: "button",
  summary: "span",
  content: "div",
});
