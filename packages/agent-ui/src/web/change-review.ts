import {
  type ChangeReviewApi,
  type ChangeReviewOptions,
  type ChangeReviewSelectedChangeReason,
  type ChangeReviewState,
  changeReviewPrimitive,
  type DiffActionDetails,
  type DiffTarget,
} from "@kind-ui/agent-ui/core";
import { createParts, type UiActionDetail } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import { defineDiff, type KindDiffElement } from "./diff.js";
import { defineFileTree, type KindFileTreeElement } from "./file-tree.js";

const DEFAULT_PARTS = `<kind-change-review-list><kind-file-tree></kind-file-tree></kind-change-review-list><kind-change-review-diff><kind-diff><kind-diff-summary></kind-diff-summary></kind-diff></kind-change-review-diff>`;

const write = <Target extends object, Key extends keyof Target>(
  target: Target,
  key: Key,
  value: Target[Key],
) => {
  if (target[key] !== value) target[key] = value;
};

/**
 * `<kind-change-review>` fills in a `kind-file-tree` and a `kind-diff` when it has no children, and writes the
 * selected file into the Diff as a `kind-change-review-file`. `files` is a property. `can-keep` and `can-undo`
 * offer Keep and Undo, which fire `keep` and `undo` on the review with the target as `detail.value`; listeners call
 * `event.detail.waitUntil(promise)`. Selecting another file fires `selectedchange`.
 */
export function defineChangeReview(): void {
  if (customElements.get("kind-change-review")) return;
  defineDiff();
  defineFileTree();
  createParts(changeReviewPrimitive, {
    root: {
      tag: "kind-change-review",
      kinds: { canKeep: "boolean", canUndo: "boolean" },
      defaults: { perChange: true, agentConfirm: true },
      // Without an attribute its callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => {
        const { canKeep, canUndo } = el as KindChangeReviewElement;
        return { ...(canKeep ? {} : { onKeep: undefined }), ...(canUndo ? {} : { onUndo: undefined }) };
      },
      state: {
        selected: {
          get: (api) => api.getSelected(),
          set: (api, path) => api.select(path as string),
        },
      },
      api: ["getSelected", "select"],
      render: (el, instance) => {
        if (!el.firstElementChild) el.innerHTML = DEFAULT_PARTS;
        const api = instance.api as ChangeReviewApi;
        const draw = () => {
          const state = instance.get() as ChangeReviewState;
          const tree = el.querySelector<KindFileTreeElement>("kind-change-review-list > kind-file-tree");
          if (tree) {
            const { onValueChange, onExpandedChange, value, expanded, ...props } = api.listState(state);
            write(tree, "valueHandler", onValueChange);
            write(tree, "expandedHandler", onExpandedChange);
            write(tree, "entries", props.entries);
            write(tree, "label", props.label);
            write(tree, "motion", props.motion);
            write(tree, "expanded", expanded);
            write(tree, "value", value);
          }
          const diff = el.querySelector<KindDiffElement>("kind-change-review-diff > kind-diff");
          if (!diff) return;
          const { current, onKeep, onUndo, onOpenChange, ...props } = api.diffState(state);
          write(diff, "keepHandler", onKeep);
          write(diff, "undoHandler", onUndo);
          write(diff, "openHandler", onOpenChange);
          Object.assign(diff, props);
          const file = diff.querySelector(":scope > kind-change-review-file");
          if (current === null) {
            file?.remove();
            return;
          }
          if (file?.getAttribute("value") === current) return;
          const next = el.ownerDocument.createElement("kind-change-review-file");
          next.setAttribute("value", current);
          const list = el.ownerDocument.createElement("kind-diff-list");
          const shown = el.ownerDocument.createElement("kind-diff-file");
          shown.setAttribute("value", current);
          list.append(shown);
          next.append(list);
          if (file) file.replaceWith(next);
          else diff.append(next);
        };
        draw();
        return instance.subscribe(draw);
      },
    },
    list: "kind-change-review-list",
    diff: "kind-change-review-diff",
    file: "kind-change-review-file",
  });
}

export type KindChangeReviewEvents = {
  selectedchange: UiChangeEvent<string, ChangeReviewSelectedChangeReason>;
  keep: CustomEvent<{ value: DiffTarget } & DiffActionDetails & Pick<UiActionDetail, "waitUntil">>;
  undo: CustomEvent<{ value: DiffTarget } & DiffActionDetails & Pick<UiActionDetail, "waitUntil">>;
};

export interface KindChangeReviewElement
  extends UiElement<KindChangeReviewEvents>,
    AttributeProperties<typeof changeReviewPrimitive, "api" | "selected"> {
  canKeep: boolean;
  canUndo: boolean;
  files?: ChangeReviewOptions["files"];
  get selected(): string | null;
  set selected(path: string);
  api: Pick<ChangeReviewApi, "getSelected" | "select">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-change-review": KindChangeReviewElement;
    "kind-change-review-list": HTMLElement;
    "kind-change-review-diff": HTMLElement;
    "kind-change-review-file": HTMLElement;
  }
}
