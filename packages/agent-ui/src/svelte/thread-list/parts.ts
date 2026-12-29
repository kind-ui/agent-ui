import { type ThreadListGridState, threadListPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/svelte/primitive";
import { getContext, setContext } from "svelte";

export const parts = createParts(threadListPrimitive, {
  root: "nav",
  new: "button",
  viewport: "div",
  grid: "div",
  heading: "div",
  "heading-cell": "div",
  "group-toggle": "button",
  row: "div",
  "link-cell": "div",
  link: "a",
  "row-icon": "span",
  meta: "span",
  status: "span",
  unread: "span",
  summary: "span",
  time: "span",
  editor: "input",
  "more-cell": "div",
  more: "button",
  unarchive: "button",
  "fold-row": "div",
  "fold-cell": "div",
  fold: "button",
  empty: "p",
  menu: "div",
  "menu-content": "div",
  dialog: "div",
  "dialog-error": "span",
  "dialog-cancel": "button",
  "dialog-delete": "button",
  end: "div",
  retry: "button",
  instructions: "span",
  "preview-card": "div",
  preview: "div",
});

type PreviewController = () => ThreadListGridState["preview"];

const key = Symbol("kind-thread-list-preview");

/** The Hover Card each link joins, while `hoverPreview` is set. */
export const setPreview = (controller: PreviewController) => setContext(key, controller);
export const previewController = () => getContext<PreviewController | undefined>(key);
