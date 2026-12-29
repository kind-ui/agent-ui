import { attachmentsPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(attachmentsPrimitive, {
  root: "ul",
  item: "li",
  image: "img",
  video: "video",
  icon: "img",
  open: "span",
  remove: "span",
  retry: "span",
});
