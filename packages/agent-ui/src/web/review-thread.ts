import {
  elementMessages,
  type ReviewThreadApi,
  type ReviewThreadOptions,
  type ReviewThreadState,
  reviewThreadPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts, type UiActionDetail, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiElement } from "@ui-sdk/web/events";
import { defineInternalTextarea } from "./internal/textarea.js";
import { defineMarkdown } from "./markdown.js";

const PARTS =
  "<kind-review-thread-toggle><button></button></kind-review-thread-toggle>" +
  "<kind-review-thread-comments></kind-review-thread-comments>" +
  "<kind-review-thread-error></kind-review-thread-error>" +
  '<kind-review-thread-composer><kind-internal-textarea><ui-textarea><textarea rows="3"></textarea></ui-textarea></kind-internal-textarea><span data-review-thread-composer-actions><kind-review-thread-composer-cancel><button></button></kind-review-thread-composer-cancel><kind-review-thread-composer-submit><button></button></kind-review-thread-composer-submit></span></kind-review-thread-composer>' +
  "<kind-review-thread-actions><kind-review-thread-reply><button></button></kind-review-thread-reply><kind-review-thread-resolve><button></button></kind-review-thread-resolve></kind-review-thread-actions>";

const COMMENT =
  "<span data-review-thread-author></span><div data-review-thread-body><kind-markdown></kind-markdown></div><div data-review-thread-comment-actions><kind-review-thread-comment-edit><button></button></kind-review-thread-comment-edit><kind-review-thread-comment-delete><button></button></kind-review-thread-comment-delete></div><span data-review-thread-error></span>";

// Parts this element filled in. A part someone wrote into keeps what they wrote, as React's children do. Kept
// across instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();

const fillWith = (el: Element, html: string) => {
  el.innerHTML = html;
  owned.add(el);
  for (const part of el.querySelectorAll("*")) owned.add(part);
};

const write = <Target extends object, Key extends keyof Target>(
  target: Target | null | undefined,
  key: Key,
  value: Target[Key],
) => {
  if (target && target[key] !== value) target[key] = value;
};

const setText = (el: Element | null | undefined, value: string) => {
  if (el && owned.has(el) && el.textContent !== value) el.textContent = value;
};

const label = (part: Element | null, value: string) => setText(part?.querySelector("button"), value);

// Comments this element added, by id, so it moves and removes only its own.
const commentsOf = new WeakMap<Element, Map<string, Element>>();

const drawComments = (list: Element, state: ReviewThreadState) => {
  if (!owned.has(list) && list.firstElementChild) return;
  owned.add(list);
  const existing = commentsOf.get(list) ?? new Map<string, Element>();
  commentsOf.set(list, existing);
  const wanted = new Set(state.order);
  for (const [id, row] of existing) {
    if (wanted.has(id)) continue;
    row.remove();
    existing.delete(id);
  }
  let next: Element | null = null;
  for (let i = state.order.length - 1; i >= 0; i--) {
    const id = state.order[i] as string;
    let row = existing.get(id);
    if (!row) {
      row = list.ownerDocument.createElement("kind-review-thread-comment");
      row.setAttribute("value", id);
      fillWith(row, COMMENT);
      existing.set(id, row);
    }
    if (row.nextElementSibling !== next || row.parentNode !== list) list.insertBefore(row, next);
    next = row;
    const view = state.comments[id];
    if (!view) continue;
    setText(row.querySelector("[data-review-thread-author]"), view.author);
    write(row.querySelector<HTMLElement & { source?: string }>("kind-markdown"), "source", view.body);
    const actions = row.querySelector<HTMLElement>("[data-review-thread-comment-actions]");
    write(actions, "hidden", !view.canEdit && !view.canDelete);
    label(row.querySelector("kind-review-thread-comment-edit"), state.t("edit"));
    label(row.querySelector("kind-review-thread-comment-delete"), state.t("delete"));
    const error = row.querySelector<HTMLElement>(":scope > [data-review-thread-error]");
    setText(error, view.error);
    write(error, "hidden", view.error === "");
  }
};

const draw = (el: Element, state: ReviewThreadState, api: ReviewThreadApi) => {
  const toggle = el.querySelector(":scope > kind-review-thread-toggle > button");
  if (toggle && owned.has(toggle)) {
    const words = [state.title, state.status, state.count];
    if (toggle.getAttribute("data-words") !== words.join("\n")) {
      toggle.setAttribute("data-words", words.join("\n"));
      const span = (name: string, value: string) => {
        const item = el.ownerDocument.createElement("span");
        item.setAttribute(`data-review-thread-${name}`, "");
        item.textContent = value;
        return item;
      };
      toggle.replaceChildren(
        span("title", state.title),
        ...(state.status ? [span("status", state.status)] : []),
        span("count", state.count),
      );
    }
  }
  const list = el.querySelector(":scope > kind-review-thread-comments");
  if (list) drawComments(list, state);
  setText(el.querySelector(":scope > kind-review-thread-error"), state.error);
  label(el.querySelector("kind-review-thread-reply"), state.t("reply"));
  label(el.querySelector("kind-review-thread-resolve"), state.t(state.resolved ? "reopen" : "resolve"));
  const composer = el.querySelector(":scope > kind-review-thread-composer");
  if (composer && state.composer) {
    const input = api.internal.input();
    const box = composer.querySelector("textarea");
    if (box && owned.has(box)) {
      write(box, "ariaLabel", input.label);
      write(box, "readOnly", input.readOnly);
      write(box, "placeholder", input.placeholder);
    }
    write(
      composer.querySelector<Element & { controller?: unknown }>("ui-textarea"),
      "controller",
      input.controller,
    );
    let error = composer.querySelector(":scope > [data-review-thread-error]");
    if (!error && state.composer.error && owned.has(composer)) {
      error = el.ownerDocument.createElement("span");
      error.setAttribute("data-review-thread-error", "");
      owned.add(error);
      composer.insertBefore(error, composer.querySelector(":scope > [data-review-thread-composer-actions]"));
    }
    setText(error, state.composer.error);
    label(composer.querySelector("kind-review-thread-composer-cancel"), state.t("cancel"));
    const submit = state.sending ? "sending" : state.composer.editing !== undefined ? "save" : "reply";
    label(composer.querySelector("kind-review-thread-composer-submit"), state.t(submit));
  }
};

/**
 * `<kind-review-thread>` shows one review thread: its title, its comments, Reply and Resolve, and the box a reply or
 * an edit is written in. `thread` is a property. The `can-reply`, `can-resolve`, `can-edit-comment` and
 * `can-delete-comment` attributes offer those actions, which fire `reply`, `resolve`, `editcomment` and
 * `deletecomment`; listeners call `event.detail.waitUntil(promise)`, and a rejected promise shows its error.
 */
export function defineReviewThread(): void {
  if (customElements.get("kind-review-thread")) return;
  defineMarkdown();
  defineInternalTextarea();
  createParts(reviewThreadPrimitive, {
    root: {
      tag: "kind-review-thread",
      kinds: {
        canReply: "boolean",
        canResolve: "boolean",
        canEditComment: "boolean",
        canDeleteComment: "boolean",
      },
      // Without an attribute its callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      options: (el) => {
        const element = el as KindReviewThreadElement;
        return {
          messages: elementMessages(el),
          ...(element.canReply ? {} : { onReply: undefined }),
          ...(element.canResolve ? {} : { onResolve: undefined }),
          ...(element.canEditComment ? {} : { onEditComment: undefined }),
          ...(element.canDeleteComment ? {} : { onDeleteComment: undefined }),
        };
      },
      render: (el, instance) => {
        if (!el.firstElementChild) fillWith(el, PARTS);
        const api = instance.api as ReviewThreadApi;
        const repaint = () => draw(el, instance.get(), api);
        repaint();
        const unsubscribe = instance.subscribe(repaint);
        const arrivals = new MutationObserver(repaint);
        arrivals.observe(el, { childList: true });
        return () => {
          unsubscribe();
          arrivals.disconnect();
        };
      },
    },
    toggle: { tag: "kind-review-thread-toggle", target: wrappedButton, display: "contents" },
    comments: "kind-review-thread-comments",
    comment: "kind-review-thread-comment",
    "comment-edit": { tag: "kind-review-thread-comment-edit", target: wrappedButton, display: "contents" },
    "comment-delete": {
      tag: "kind-review-thread-comment-delete",
      target: wrappedButton,
      display: "contents",
    },
    error: "kind-review-thread-error",
    actions: "kind-review-thread-actions",
    reply: { tag: "kind-review-thread-reply", target: wrappedButton, display: "contents" },
    resolve: { tag: "kind-review-thread-resolve", target: wrappedButton, display: "contents" },
    composer: "kind-review-thread-composer",
    "composer-cancel": {
      tag: "kind-review-thread-composer-cancel",
      target: wrappedButton,
      display: "contents",
    },
    "composer-submit": {
      tag: "kind-review-thread-composer-submit",
      target: wrappedButton,
      display: "contents",
    },
  });
}

type Detail<Value> = CustomEvent<{ value: Value } & Pick<UiActionDetail, "waitUntil">>;

export type KindReviewThreadEvents = {
  reply: Detail<string>;
  resolve: Detail<boolean>;
  editcomment: Detail<{ commentId: string; body: string }>;
  deletecomment: Detail<string>;
};

export interface KindReviewThreadElement
  extends UiElement<KindReviewThreadEvents>,
    Pick<ReviewThreadOptions, "messages" | "labels">,
    AttributeProperties<typeof reviewThreadPrimitive, "api"> {
  thread?: ReviewThreadOptions["thread"];
  canReply: boolean;
  canResolve: boolean;
  canEditComment: boolean;
  canDeleteComment: boolean;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-review-thread": KindReviewThreadElement;
    "kind-review-thread-toggle": HTMLElement;
    "kind-review-thread-comments": HTMLElement;
    "kind-review-thread-comment": HTMLElement;
    "kind-review-thread-comment-edit": HTMLElement;
    "kind-review-thread-comment-delete": HTMLElement;
    "kind-review-thread-error": HTMLElement;
    "kind-review-thread-actions": HTMLElement;
    "kind-review-thread-reply": HTMLElement;
    "kind-review-thread-resolve": HTMLElement;
    "kind-review-thread-composer": HTMLElement;
    "kind-review-thread-composer-cancel": HTMLElement;
    "kind-review-thread-composer-submit": HTMLElement;
  }
}
