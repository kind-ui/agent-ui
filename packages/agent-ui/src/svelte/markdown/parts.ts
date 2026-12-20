import { markdownMathPrimitive, markdownViewPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(markdownViewPrimitive, { root: "div" });
export const math = createParts(markdownMathPrimitive, { root: "span" });
