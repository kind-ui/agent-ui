import { shortcutsSheetPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { withMessages } from "../internal/messages.js";

export const parts = withMessages(
  createParts(shortcutsSheetPrimitive, {
    root: "div",
    trigger: "button",
    backdrop: "div",
    viewport: "div",
    content: "div",
    title: "h2",
    list: "div",
    empty: "p",
    close: "button",
  }),
);
