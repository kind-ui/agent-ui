import { factsPrimitive } from "@kind-ui/agent-ui/genui";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(factsPrimitive, {
  root: "dl",
  item: "div",
  label: "dt",
  value: "dd",
  hint: "dd",
});
