import { checkpointPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { withMessages } from "../internal/messages.js";

export const parts = withMessages(
  createParts(checkpointPrimitive, {
    root: "div",
    label: "span",
    description: "span",
    line: "span",
    "disabled-reason": "span",
    restore: "div",
    restored: "span",
    scope: "div",
    compare: "button",
    error: "span",
    cancel: "button",
    confirm: "button",
  }),
);
