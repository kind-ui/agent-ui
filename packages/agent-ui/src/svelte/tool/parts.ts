import { toolPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(toolPrimitive, {
  root: "div",
  trigger: "button",
  icon: "span",
  title: "span",
  detail: "span",
  "title-link": "span",
  meta: "span",
  approval: "span",
  content: "div",
  command: "pre",
  "command-toggle": "button",
  input: "div",
  "input-copy": "button",
  output: "div",
  "output-copy": "button",
  error: "p",
  retry: "button",
});
