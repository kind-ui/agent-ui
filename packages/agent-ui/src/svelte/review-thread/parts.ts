import { reviewThreadPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { withMessages } from "../internal/messages.js";

export const parts = withMessages(
  createParts(reviewThreadPrimitive, {
    root: "section",
    toggle: "button",
    comments: "ul",
    comment: "li",
    "comment-edit": "button",
    "comment-delete": "button",
    error: "p",
    actions: "div",
    reply: "button",
    resolve: "button",
    composer: "div",
    "composer-cancel": "button",
    "composer-submit": "button",
  }),
);
