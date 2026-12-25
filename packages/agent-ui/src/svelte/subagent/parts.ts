import { subagentPanelPrimitive, subagentPreviewPrimitive, subagentPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(subagentPrimitive, {
  root: "div",
  trigger: "button",
  avatar: "span",
  icon: "span",
  title: "span",
  meta: "span",
  content: "div",
  children: "div",
  cancel: "button",
  result: "div",
});

export const panel = createParts(subagentPanelPrimitive, {
  root: "div",
  viewport: "div",
  list: "div",
  row: "div",
  empty: "p",
});

export const preview = createParts(subagentPreviewPrimitive, {
  root: "div",
  trigger: "button",
  content: "div",
  mark: "span",
});
