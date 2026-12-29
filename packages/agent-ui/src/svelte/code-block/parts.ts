import { codeBlockPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { withMessages } from "../internal/messages.js";

export const parts = withMessages(
  createParts(codeBlockPrimitive, {
    root: "div",
    surface: "div",
    header: "div",
    actions: "span",
    language: "span",
    view: "button",
    wrap: "button",
    copy: "button",
    code: "pre",
    diagram: "div",
    retry: "button",
    "full-screen": "button",
    "zoom-out": "button",
    "zoom-reset": "button",
    "zoom-in": "button",
  }),
);
