import type { DiffFile } from "@kind-ui/agent-ui";
import type { DiffActionDetails } from "@kind-ui/agent-ui/core";
import { defineChangeReview } from "../../../../src/web/change-review.js";
import { type ChangeReviewLog, manyFiles, review } from "../../shared/change-review.js";
import { createDiffHost } from "../../shared/diff.js";
import { expose } from "../../shared/expose.js";

const log: ChangeReviewLog = { selected: [] };

const live = (root: HTMLElement, initial: DiffFile[], { actions = true, refuse = false } = {}) => {
  defineChangeReview();
  let current = initial;
  const el = document.createElement("kind-change-review");
  el.id = "review";
  el.files = initial;
  const host = createDiffHost(
    () => current,
    (next) => {
      current = next;
      el.files = next;
    },
  );
  if (actions) {
    el.canKeep = true;
    el.canUndo = true;
    const listen = (name: "keep" | "undo", call: typeof host.onKeep) =>
      el.addEventListener(name, (event) => {
        const { value, waitUntil, ...details } = event.detail;
        waitUntil(call(value, details as DiffActionDetails) as Promise<void>);
      });
    listen("keep", host.onKeep);
    listen("undo", host.onUndo);
  }
  el.addEventListener("selectedchange", (event) => {
    log.selected.push(`${event.detail.value} ${event.detail.reason}`);
    if (refuse) event.preventDefault();
  });
  const page = document.createElement("div");
  page.className = "flex w-[64rem] max-w-full flex-col gap-4 p-6";
  const button = (text: string) =>
    Object.assign(document.createElement("button"), { type: "button", textContent: text });
  page.append(button("Before"), el, button("After"));
  root.append(page);
  expose({ kindDiff: host.handle, kindLog: log });
};

export const cases = {
  all: (root: HTMLElement) => live(root, review),
  static: (root: HTMLElement) => live(root, review, { actions: false }),
  refused: (root: HTMLElement) => live(root, review, { refuse: true }),
  budget: (root: HTMLElement, params: URLSearchParams) =>
    live(root, manyFiles(Number(params.get("files") ?? 5))),
};

// The Diff asks a person to confirm an agent's actions while Undo is offered; the spec plays that person.
export const allow = () => true;
