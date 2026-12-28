import { conversationPrimitive, followJumpPrimitive, followMinimapPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const FollowJump = createParts(followJumpPrimitive, { root: "button" }).Root;
export const FollowMinimap = createParts(followMinimapPrimitive, { root: "div" }).Root;

export const parts = createParts(conversationPrimitive, {
  root: "div",
  viewport: "div",
  content: "div",
  row: "div",
  jump: "button",
  empty: "div",
  "empty-title": "div",
  "empty-description": "div",
  skeleton: "div",
  loading: "div",
  error: "div",
  "error-icon": "span",
  "error-text": "div",
  retry: "button",
  marks: "div",
  mark: "span",
  "turn-rail": "div",
  minimap: "div",
  "turn-mark": "button",
  earlier: "div",
  "new-since": "div",
});
