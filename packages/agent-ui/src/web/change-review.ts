import {
  type ChangeReviewApi,
  type ChangeReviewExpandedChangeReason,
  type ChangeReviewOptions,
  type ChangeReviewSelectedChangeReason,
  type ChangeReviewState,
  changeReviewPrimitive,
  type DiffActionDetails,
  type DiffTarget,
  type DiffView,
  type DiffViewReason,
} from "@kind-ui/agent-ui/core";
import { createParts, type UiActionDetail, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";
import { defineDiff, type KindDiffElement } from "./diff.js";
import { defineFileTree, type KindFileTreeElement } from "./file-tree.js";

const DEFAULT_PARTS = `<kind-change-review-header><kind-change-review-title></kind-change-review-title> <kind-change-review-counts></kind-change-review-counts> <kind-change-review-trigger><button></button></kind-change-review-trigger></kind-change-review-header><kind-change-review-body></kind-change-review-body>`;

const BODY_PARTS = `<kind-change-review-list><kind-file-tree></kind-file-tree></kind-change-review-list><kind-change-review-diff><kind-diff><kind-diff-summary></kind-diff-summary></kind-diff></kind-change-review-diff>`;

// Parts this element filled in. A part someone wrote into keeps what they wrote. Kept across instances, because UI
// SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();
const drawn = new WeakMap<Element, string>();

/** Draws `key`'s content into an empty or owned part, once per key. */
const fill = (part: Element | null, key: string, paint: (part: Element) => void) => {
  if (!part || !(owned.has(part) || (!part.firstElementChild && !part.textContent?.trim()))) return;
  owned.add(part);
  if (drawn.get(part) === key) return;
  drawn.set(part, key);
  paint(part);
};

const span = (part: Element, attrs: Record<string, string>, text = "") => {
  const el = part.ownerDocument.createElement("span");
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.textContent = text;
  return el;
};

const write = <Target extends object, Key extends keyof Target>(
  target: Target,
  key: Key,
  value: Target[Key],
) => {
  if (target[key] !== value) target[key] = value;
};

/**
 * `<kind-change-review>` fills in its header (title, counts and Review, shown with `collapsible`) and a body holding a
 * `kind-file-tree` and a `kind-diff` when it has no children, and writes the
 * selected file into the Diff as a `kind-change-review-file`. `files` is a property. `can-keep` and `can-undo`
 * offer Keep and Undo, which fire `keep` and `undo` on the review with the target as `detail.value`; listeners call
 * `event.detail.waitUntil(promise)`. Selecting another file fires `selectedchange`, and Review or Escape in a
 * collapsible review fires `expandedchange`.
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
        view: { get: (api) => api.getView(), set: (api, view) => api.setView(view as DiffView) },
        selected: {
          get: (api) => api.getSelected(),
          set: (api, path) => api.select(path as string),
        },
        expanded: {
          get: (api) => api.isExpanded(),
          set: (api, expanded) => api.setExpanded(expanded as boolean),
        },
      },
      api: ["getSelected", "select"],
      render: (el, instance) => {
        if (!el.firstElementChild) {
          el.innerHTML = DEFAULT_PARTS;
          const body = el.querySelector("kind-change-review-body");
          if (body) owned.add(body);
        }
        const api = instance.api as ChangeReviewApi;
        const draw = () => {
          const state = instance.get() as ChangeReviewState;
          const { added, removed, name } = state.counts;
          fill(el.querySelector("kind-change-review-title"), state.title, (part) => {
            part.textContent = state.title;
          });
          fill(el.querySelector("kind-change-review-counts"), `${added} ${removed} ${name}`, (part) => {
            const shown = span(part, { "aria-hidden": "true" });
            if (added) shown.append(span(part, { "data-diff-added": "" }, added));
            if (added && removed) shown.append(" ");
            if (removed) shown.append(span(part, { "data-diff-removed": "" }, removed));
            part.replaceChildren(shown, span(part, { "data-diff-hidden": "" }, name));
          });
          const review = el.querySelector("kind-change-review-trigger > button");
          if (review && !review.textContent?.trim()) review.textContent = "Review";
          // A body this element filled holds the list and the Diff only while it shows, as React mounts them.
          const folded = state.collapsible && !state.expanded;
          const body = el.querySelector(":scope > kind-change-review-body");
          if (body && owned.has(body)) {
            if (folded) body.replaceChildren();
            else if (!body.firstElementChild) body.innerHTML = BODY_PARTS;
          }
          if (folded) return;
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
          const {
            current,
            onKeep,
            onUndo,
            onOpenChange,
            onViewChange,
            highlight,
            keepLabel,
            undoLabel,
            ...props
          } = api.diffState(state);
          write(diff, "keepHandler", onKeep);
          write(diff, "undoHandler", onUndo);
          write(diff, "openHandler", onOpenChange);
          write(diff, "viewHandler", onViewChange);
          write(diff, "highlight", highlight);
          write(diff, "keepLabel", keepLabel);
          write(diff, "undoLabel", undoLabel);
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
    header: "kind-change-review-header",
    title: "kind-change-review-title",
    counts: "kind-change-review-counts",
    trigger: { tag: "kind-change-review-trigger", target: wrappedButton, display: "contents" },
    body: "kind-change-review-body",
    list: "kind-change-review-list",
    diff: "kind-change-review-diff",
    file: "kind-change-review-file",
  });
}

export type KindChangeReviewEvents = {
  selectedchange: UiChangeEvent<string, ChangeReviewSelectedChangeReason>;
  expandedchange: UiChangeEvent<boolean, ChangeReviewExpandedChangeReason>;
  viewchange: UiChangeEvent<Required<DiffView>, DiffViewReason>;
  keep: CustomEvent<{ value: DiffTarget } & DiffActionDetails & Pick<UiActionDetail, "waitUntil">>;
  undo: CustomEvent<{ value: DiffTarget } & DiffActionDetails & Pick<UiActionDetail, "waitUntil">>;
};

export interface KindChangeReviewElement
  extends UiElement<KindChangeReviewEvents>,
    AttributeProperties<typeof changeReviewPrimitive, "api" | "selected" | "expanded"> {
  canKeep: boolean;
  canUndo: boolean;
  files?: ChangeReviewOptions["files"];
  view?: ChangeReviewOptions["view"];
  defaultView?: ChangeReviewOptions["defaultView"];
  get selected(): string | null;
  set selected(path: string);
  get expanded(): boolean;
  set expanded(expanded: boolean);
  api: Pick<ChangeReviewApi, "getSelected" | "select">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-change-review": KindChangeReviewElement;
    "kind-change-review-header": HTMLElement;
    "kind-change-review-title": HTMLElement;
    "kind-change-review-counts": HTMLElement;
    "kind-change-review-trigger": HTMLElement;
    "kind-change-review-body": HTMLElement;
    "kind-change-review-list": HTMLElement;
    "kind-change-review-diff": HTMLElement;
    "kind-change-review-file": HTMLElement;
  }
}
