import { threadSearchPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { withMessages } from "../internal/messages.js";

export const parts = withMessages(
  createParts(threadSearchPrimitive, {
    root: "div",
    trigger: "button",
    backdrop: "div",
    content: "div",
    viewport: "div",
    command: "div",
    item: "span",
    note: "p",
    shortcut: "kbd",
    hints: "div",
    status: "span",
  }),
);
