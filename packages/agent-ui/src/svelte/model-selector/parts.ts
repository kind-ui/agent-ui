import { modelSelectorPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { withMessages } from "../internal/messages.js";

export const parts = withMessages(
  createParts(modelSelectorPrimitive, {
    root: "div",
    trigger: "button",
    backdrop: "div",
    content: "div",
    viewport: "div",
    command: "div",
    item: "span",
    note: "p",
    rail: "div",
    pin: "span",
    rows: "div",
  }),
);
