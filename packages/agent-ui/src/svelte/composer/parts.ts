import { composerPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(composerPrimitive, {
  root: "form",
  input: "div",
  "length-alert": "div",
  "trigger-menu": "div",
  "trigger-heading": "div",
  "trigger-back": "span",
  attachments: "div",
  submit: "button",
  steer: "button",
  "send-menu": "div",
  "send-menu-trigger": "span",
  controls: "div",
  "controls-more": "span",
  stop: "button",
  restored: "div",
  discard: "button",
  stash: "button",
  "restore-stash": "button",
});
