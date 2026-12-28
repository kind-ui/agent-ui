import { questionPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(questionPrimitive, {
  root: "form",
  description: "p",
  progress: "p",
  item: "fieldset",
  prompt: "legend",
  "item-description": "p",
  choices: "div",
  text: "div",
  field: "div",
  "item-error": "p",
  actions: "div",
  back: "button",
  submit: "button",
  skip: "button",
  status: "span",
  "status-icon": "span",
  error: "span",
  summary: "div",
  "summary-icon": "span",
  byline: "span",
  note: "span",
  preview: "div",
});
