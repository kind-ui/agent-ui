import { terminalPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { withMessages } from "../internal/messages.js";

export const parts = withMessages(
  createParts(terminalPrimitive, {
    root: "div",
    trigger: "button",
    icon: "span",
    title: "span",
    exit: "span",
    meta: "span",
    approval: "div",
    content: "div",
    command: "div",
    copy: "button",
    resize: "div",
    "output-status": "div",
    viewport: "div",
    output: "div",
    line: "div",
    jump: "button",
  }),
);
