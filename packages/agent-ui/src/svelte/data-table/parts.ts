import { dataTablePrimitive } from "@kind-ui/agent-ui/experimental/genui/data-table";
import { createParts } from "@ui-sdk/svelte/primitive";

export const parts = createParts(dataTablePrimitive, {
  root: "div",
  caption: "div",
  header: "div",
  copy: "button",
  table: "table",
  column: "th",
  sort: "button",
  body: "tbody",
});
