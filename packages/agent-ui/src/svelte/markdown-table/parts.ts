import { markdownTablePrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { withMessages } from "../internal/messages.js";

export const parts = withMessages(
  createParts(markdownTablePrimitive, {
    root: "div",
    header: "div",
    copy: "button",
    formats: "span",
    "formats-trigger": "span",
    "formats-content": "span",
    table: "table",
  }),
);
