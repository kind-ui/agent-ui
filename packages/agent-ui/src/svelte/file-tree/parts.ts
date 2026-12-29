import { fileTreePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { withMessages } from "../internal/messages.js";

export const parts = withMessages(
  createParts(fileTreePrimitive, {
    root: "div",
    item: "span",
    counts: "span",
    badge: "span",
  }),
);
