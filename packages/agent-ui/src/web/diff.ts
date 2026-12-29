import {
  codeSpans,
  type DiffActionDetails,
  type DiffApi,
  type DiffCommentDetails,
  type DiffCommentDraft,
  type DiffCommentEdit,
  type DiffCommentTarget,
  type DiffLineView,
  type DiffOpenReason,
  type DiffOptions,
  type DiffResolveTarget,
  type DiffState,
  type DiffTableRow,
  type DiffTarget,
  type DiffView,
  type DiffViewReason,
  diffPrimitive,
  elementMessages,
} from "@kind-ui/agent-ui/core";
import { createParts, type UiActionDetail, wrappedButton } from "@ui-sdk/web";
import type { AttributeProperties, UiChangeEvent, UiElement } from "@ui-sdk/web/events";

const PENDING = `<span data-kind-pending-mark data-status-mark data-status="running" aria-hidden="true"></span>`;

const DIFF_SUMMARY_PARTS = `<div data-diff-heading><kind-diff-summary-title></kind-diff-summary-title><kind-diff-summary-counts></kind-diff-summary-counts><kind-diff-summary-progress></kind-diff-summary-progress><kind-diff-summary-outcome></kind-diff-summary-outcome></div><kind-diff-summary-mark></kind-diff-summary-mark><kind-diff-summary-actions><kind-diff-undo-all-question></kind-diff-undo-all-question><kind-diff-undo-all><button></button></kind-diff-undo-all><kind-diff-keep-all><button>${PENDING}</button></kind-diff-keep-all><kind-diff-undo-all-cancel><button></button></kind-diff-undo-all-cancel><kind-diff-undo-all-confirm><button>${PENDING}</button></kind-diff-undo-all-confirm></kind-diff-summary-actions><kind-diff-summary-error></kind-diff-summary-error>`;

const DEFAULT_PARTS = `<kind-diff-summary></kind-diff-summary><kind-diff-list></kind-diff-list>`;

const FILE_PARTS = `<kind-diff-file-trigger><button><span data-diff-name><kind-diff-file-path></kind-diff-file-path><kind-diff-file-old-path></kind-diff-file-old-path></span><kind-diff-file-status></kind-diff-file-status><kind-diff-file-counts></kind-diff-file-counts><kind-diff-file-mark></kind-diff-file-mark></button></kind-diff-file-trigger><kind-diff-file-actions><kind-diff-file-error></kind-diff-file-error><kind-diff-file-undo><button></button></kind-diff-file-undo><kind-diff-file-keep><button></button></kind-diff-file-keep><kind-diff-file-outcome></kind-diff-file-outcome></kind-diff-file-actions><kind-diff-file-content><kind-diff-file-note></kind-diff-file-note><kind-diff-viewport><kind-diff-table></kind-diff-table></kind-diff-viewport></kind-diff-file-content>`;

const LINE_CELLS = `<kind-diff-old-number></kind-diff-old-number><kind-diff-new-number></kind-diff-new-number><kind-diff-sign></kind-diff-sign><kind-diff-code></kind-diff-code>`;

// A side of a pair shows its own number, and draws its sign in its code.
const PAIR_LINES = ["old", "new"].map(
  (side) => `<kind-diff-${side}-number></kind-diff-${side}-number><kind-diff-code></kind-diff-code>`,
);

const TOOLS = `<kind-diff-split-toggle><button></button></kind-diff-split-toggle><kind-diff-wrap-toggle><button></button></kind-diff-wrap-toggle><kind-diff-whitespace-toggle><button></button></kind-diff-whitespace-toggle>`;

const THREAD_PARTS = `<kind-diff-thread-cell><kind-diff-thread-toggle><button></button></kind-diff-thread-toggle><kind-diff-thread-comments></kind-diff-thread-comments><span data-diff-thread-actions><kind-diff-thread-reply><button></button></kind-diff-thread-reply><kind-diff-thread-resolve><button></button></kind-diff-thread-resolve></span></kind-diff-thread-cell>`;

const COMPOSER_PARTS = `<kind-diff-composer-cell><kind-internal-textarea><ui-textarea><textarea rows="3"></textarea></ui-textarea></kind-internal-textarea><span data-diff-composer-actions><kind-diff-composer-cancel><button></button></kind-diff-composer-cancel><kind-diff-composer-submit><button></button></kind-diff-composer-submit></span></kind-diff-composer-cell>`;

const CHANGE_PARTS = `<kind-diff-change-title><span data-diff-change-text></span><kind-diff-change-error></kind-diff-change-error><kind-diff-change-undo><button></button></kind-diff-change-undo><kind-diff-change-keep><button></button></kind-diff-change-keep><kind-diff-change-outcome></kind-diff-change-outcome></kind-diff-change-title>`;

// Parts this element filled in. A part someone wrote into keeps what they wrote, as React's children do. Kept
// across instances, because UI SDK rebuilds one when the element returns to the page.
const owned = new WeakSet<Element>();
const drawn = new WeakMap<Element, unknown>();

// Parts drawn from a template are this element's to fill in.
const fillWith = (el: Element, html: string) => {
  el.innerHTML = html;
  for (const part of el.querySelectorAll("*")) owned.add(part);
};

const ownable = (part: Element | null | undefined): part is Element =>
  !!part && (owned.has(part) || (!part.firstElementChild && !part.textContent?.trim()));

/** Draws `value` into an empty or owned part, once per value. */
const draw = <Value>(
  part: Element | null | undefined,
  value: Value,
  paint: (part: Element, value: Value) => void,
) => {
  if (!ownable(part)) return;
  owned.add(part);
  if (drawn.get(part) === value) return;
  drawn.set(part, value);
  paint(part, value);
};

const element = (part: Element, tag: string, attrs: Record<string, string> = {}, text = "") => {
  const el = part.ownerDocument.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.textContent = text;
  return el;
};

const text = (part: Element, value: string) => {
  part.replaceChildren(
    ...codeSpans(value).map((piece, index) => (index % 2 ? element(part, "code", {}, piece) : piece)),
  );
};

// A button part's text goes into its button, after any running mark.
const label = (part: Element, value: string) => {
  const button = part.querySelector("button");
  if (!button) return;
  const mark = button.querySelector("[data-kind-pending-mark]");
  button.replaceChildren(...(mark ? [mark] : []), value);
};

const counts = (
  part: Element,
  { added, removed, name }: { added: string; removed: string; name: string },
) => {
  const shown = element(part, "span", { "aria-hidden": "true" });
  if (added) shown.append(element(part, "span", { "data-diff-added": "" }, added));
  if (added && removed) shown.append(" ");
  if (removed) shown.append(element(part, "span", { "data-diff-removed": "" }, removed));
  part.replaceChildren(shown, element(part, "span", { "data-diff-hidden": "" }, name));
};

const outcome = (part: Element, { text: words, working }: { text: string; working: boolean }) => {
  const mark = element(part, "span", {
    "data-status-mark": "",
    "data-status": "running",
    "aria-hidden": "true",
  });
  part.replaceChildren(...(working ? [mark] : []), words);
};

const code = (part: Element, line: DiffLineView) => {
  if (line.kind === "collapsed") {
    const button = element(part, "kind-diff-collapsed");
    button.append(element(part, "button", {}, line.show));
    part.replaceChildren(button, element(part, "kind-diff-collapsed-text", {}, line.hiddenText));
    return;
  }
  const pieces = line.pieces.map((piece) => {
    const run = element(part, "span", {}, piece.text);
    if (piece.color) run.style.color = piece.color;
    if (piece.changed) run.setAttribute("data-diff-changed", "");
    if (piece.fontStyle) run.setAttribute(`data-${piece.fontStyle}`, "");
    return run;
  });
  const wrap = line.kind === "add" ? "ins" : line.kind === "remove" ? "del" : undefined;
  const body = wrap ? element(part, wrap) : undefined;
  body?.append(...pieces);
  const rest = [
    ...(line.prefix ? [element(part, "span", { "data-diff-hidden": "" }, `${line.prefix} `)] : []),
    ...(body ? [body] : pieces),
  ];
  if (!line.comment) {
    part.replaceChildren(...rest);
    return;
  }
  // The comment button stays where it is, so a redraw never takes focus from it.
  let comment = part.firstElementChild;
  if (comment?.localName !== "kind-diff-line-comment") {
    comment = element(part, "kind-diff-line-comment");
    comment.append(element(part, "button"));
    part.replaceChildren(comment);
  }
  while (comment.nextSibling) comment.nextSibling.remove();
  comment.after(...rest);
};

// Children this element added to a list or table, by key, so it moves and removes only its own.
const rowsOf = new WeakMap<Element, Map<string, Element>>();

const place = (
  parent: Element,
  keys: readonly string[],
  make: (key: string) => Element,
  before: Node | null = null,
) => {
  const existing = rowsOf.get(parent) ?? new Map<string, Element>();
  rowsOf.set(parent, existing);
  const wanted = new Set(keys);
  for (const [key, row] of existing) {
    if (wanted.has(key)) continue;
    row.remove();
    existing.delete(key);
  }
  let next: Node | null = before;
  for (let i = keys.length - 1; i >= 0; i--) {
    const key = keys[i] as string;
    let row = existing.get(key);
    if (!row) {
      row = make(key);
      existing.set(key, row);
    }
    if (row.nextSibling !== next || row.parentNode !== parent) parent.insertBefore(row, next);
    next = row;
  }
};

const drawLine = (row: Element | undefined, line: DiffLineView | undefined) => {
  if (line) draw(row?.querySelector(":scope > kind-diff-code"), line, code);
};

const drawThread = (row: Element, key: string, state: DiffState) => {
  const thread = state.threads[key];
  if (!thread) return;
  draw(row.querySelector("kind-diff-thread-toggle"), thread, (part, { title, status, count }) =>
    part
      .querySelector("button")
      ?.replaceChildren(
        element(part, "span", { "data-diff-thread-title": "" }, title),
        ...(status ? [element(part, "span", { "data-diff-thread-status": "" }, status)] : []),
        element(part, "span", { "data-diff-thread-count": "" }, count),
      ),
  );
  const list = row.querySelector("kind-diff-thread-comments");
  if (list && ownable(list)) {
    owned.add(list);
    place(list, thread.comments, (comment) => element(list, "kind-diff-comment", { value: comment }));
    for (const comment of thread.comments) {
      const part = rowsOf.get(list)?.get(comment);
      const view = state.comments[comment];
      if (!part || !view) continue;
      if (!part.firstElementChild) {
        fillWith(part, `<span data-diff-comment-author></span><div data-diff-comment-body></div>`);
      }
      draw(part.querySelector("[data-diff-comment-author]"), view.author, text);
      draw(part.querySelector("[data-diff-comment-body]"), view.body, (body, source) => {
        body.textContent = source;
        markdown ??= import("./markdown.js").then(({ defineMarkdown }) => defineMarkdown());
        void markdown.then(
          () => {
            if (body.textContent === source) body.replaceChildren(element(body, "kind-markdown", { source }));
          },
          () => {
            markdown = undefined;
          },
        );
      });
      const actions = part.querySelector("[data-diff-comment-actions]");
      if (!actions && (view.canEdit || view.canDelete)) {
        const next = element(part, "div", { "data-diff-comment-actions": "" });
        fillWith(
          next,
          `<kind-diff-comment-edit><button></button></kind-diff-comment-edit><kind-diff-comment-delete><button></button></kind-diff-comment-delete>`,
        );
        part.append(next);
      } else if (actions && !view.canEdit && !view.canDelete) {
        actions.remove();
      }
      draw(part.querySelector("kind-diff-comment-edit"), state.t("edit"), label);
      draw(part.querySelector("kind-diff-comment-delete"), state.t("delete"), label);
      owned.add(part);
      placeError(part, "[data-diff-comment-actions]", view.error ?? "");
    }
  }
  placeError(row.querySelector("kind-diff-thread-cell"), "[data-diff-thread-actions]", thread.error);
  draw(row.querySelector("kind-diff-thread-reply"), state.t("reply"), label);
  draw(row.querySelector("kind-diff-thread-resolve"), state.t(thread.resolved ? "reopen" : "resolve"), label);
};

// The error before a row's buttons, present only while there is one.
const placeError = (cell: Element | null, before: string, error: string) => {
  if (!cell || !owned.has(cell)) return;
  const shown = cell.querySelector(":scope > [data-diff-error]");
  if (!error) return shown?.remove();
  const next = shown ?? element(cell, "span", { "data-diff-error": "" });
  next.textContent = error;
  if (!shown) cell.insertBefore(next, cell.querySelector(`:scope > ${before}`));
};

// Whether the Textarea loaded.
let textarea: Promise<boolean> | undefined;
let markdown: Promise<void> | undefined;

const drawComposer = (row: Element, state: DiffState, api: DiffApi, repaint: () => void) => {
  const { composer } = state;
  const input = api.comments?.input();
  if (!composer || !input) return;
  // Loaded with the first composer, so a Diff without comments carries none of it.
  textarea ??= import("./internal/textarea.js").then(
    ({ defineInternalTextarea }) => {
      defineInternalTextarea();
      return true;
    },
    () => false,
  );
  const field = row.querySelector<Element & { controller?: unknown }>("ui-textarea");
  const box = row.querySelector("textarea");
  if (box) {
    write(box, "ariaLabel", input.label);
    write(box, "readOnly", input.readOnly);
    write(box, "placeholder", input.placeholder);
  }
  if (field && customElements.get("ui-textarea")) write(field, "controller", input.controller);
  else if (field) void textarea.then((loaded) => loaded && repaint());
  placeError(row.querySelector("kind-diff-composer-cell"), "[data-diff-composer-actions]", composer.error);
  draw(row.querySelector("kind-diff-composer-cancel"), state.t("cancel"), label);
  draw(
    row.querySelector("kind-diff-composer-submit"),
    state.t(composer.working ? "sending" : composer.editing ? "save" : composer.thread ? "reply" : "comment"),
    label,
  );
};

const write = <Target extends object, Key extends keyof Target>(
  target: Target | null,
  key: Key,
  value: Target[Key],
) => {
  if (target && target[key] !== value) target[key] = value;
};

const drawFile = (file: Element, path: string, state: DiffState, api: DiffApi, repaint: () => void) => {
  const view = state.files[path];
  if (!view) return;
  const own = (tag: string) => file.querySelector(tag);
  const trigger = own(":scope > kind-diff-file-trigger");
  const headerActions = own(":scope > kind-diff-file-header-actions");
  if (!state.canComment && headerActions && owned.has(headerActions)) headerActions.remove();
  if (state.canComment && owned.has(file) && trigger && !headerActions) {
    const header = element(file, "kind-diff-file-header-actions");
    owned.add(header);
    fillWith(header, `<kind-diff-file-comment><button></button></kind-diff-file-comment>`);
    trigger.after(header);
  }
  draw(own(":scope > kind-diff-file-header-actions > kind-diff-file-comment"), state.t("comment"), label);
  draw(own("kind-diff-file-path"), view.path, (part, value) =>
    part.replaceChildren(element(part, "bdi", {}, value)),
  );
  draw(
    own("kind-diff-file-old-path"),
    view.oldPath ? state.t("renamedFrom", { path: view.oldPath }) : "",
    (part, value) => part.replaceChildren(element(part, "bdi", {}, value)),
  );
  draw(own("kind-diff-file-status"), view.statusText, text);
  draw(own("kind-diff-file-counts"), `${view.added} ${view.removed} ${view.countsName}`, (part) =>
    counts(part, {
      added: view.added > 0 ? `+${view.added.toLocaleString("en-US")}` : "",
      removed: view.removed > 0 ? `\u2212${view.removed.toLocaleString("en-US")}` : "",
      name: view.countsName,
    }),
  );
  draw(own("kind-diff-file-undo"), state.undoLabel, label);
  draw(own("kind-diff-file-keep"), state.keepLabel, label);
  draw(own("kind-diff-file-error"), view.error, text);
  draw(own("kind-diff-file-outcome"), view.outcome, (part, value) =>
    outcome(part, { text: value, working: view.working !== undefined }),
  );
  draw(own("kind-diff-file-note"), view.note, text);
  const table = own("kind-diff-table");
  if (!table || (!owned.has(table) && table.firstElementChild)) return;
  owned.add(table);
  const columns = api.columns(path);
  let head = table.querySelector(":scope > kind-diff-head");
  if (!head) {
    head = element(table, "kind-diff-head");
    table.prepend(head);
  }
  draw(head, columns, (part) =>
    part.replaceChildren(
      ...columns.map(({ key, name }) => element(part, "kind-diff-column", { value: key }, name)),
    ),
  );
  // By kind too, since the same line is another element in the split layout.
  const rows = new Map((state.tables[path] ?? []).map((row) => [`${row.kind} ${row.key}`, row]));
  place(table, [...rows.keys()], (id) => {
    const { kind, key } = rows.get(id) as DiffTableRow;
    const row = element(table, `kind-diff-${kind}`, { value: key });
    if (kind === "pair") {
      const sides = PAIR_LINES.map((cells, i) => {
        const side = element(row, "kind-diff-line", { value: `${key}|${i === 0 ? "old" : "new"}` });
        fillWith(side, cells);
        return side;
      });
      row.append(...sides);
    } else if (kind === "composer") {
      fillWith(row, COMPOSER_PARTS);
      const input = api.comments?.input();
      if (input) row.querySelector("ui-textarea")?.setAttribute("default-value", input.defaultValue);
    } else fillWith(row, kind === "change" ? CHANGE_PARTS : kind === "thread" ? THREAD_PARTS : LINE_CELLS);
    return row;
  });
  for (const [id, row] of rows) {
    const el = rowsOf.get(table)?.get(id);
    if (!el) continue;
    if (row.kind === "line") drawLine(el, state.lines[row.key]);
    if (row.kind === "pair") {
      drawLine(el.children[0], state.lines[`${row.key}|old`]);
      drawLine(el.children[1], state.lines[`${row.key}|new`]);
    }
    if (row.kind === "thread") drawThread(el, row.key, state);
    if (row.kind === "composer") drawComposer(el, state, api, repaint);
    if (row.kind !== "change") continue;
    const change = state.changes[row.key];
    if (!change) continue;
    const words = el.querySelector("[data-diff-change-text]");
    if (words && words.textContent !== change.title) words.textContent = change.title;
    draw(el.querySelector("kind-diff-change-undo"), state.undoLabel, label);
    draw(el.querySelector("kind-diff-change-keep"), state.keepLabel, label);
    draw(el.querySelector("kind-diff-change-error"), change.error, text);
    draw(el.querySelector("kind-diff-change-outcome"), change.outcome, (part, value) =>
      outcome(part, { text: value, working: change.working !== undefined }),
    );
  }
};

type Movable = Element & { moveBefore?: (node: Node, child: Node | null) => void };

const toolsOf = new WeakMap<Element, Element>();

/** The view's toggles, in the summary, or in a single file's row since it has no summary. */
const placeTools = (el: Element, single: boolean) => {
  const written = [...el.querySelectorAll("kind-diff-tools")].filter((each) => each !== toolsOf.get(el));
  for (const each of written) if (!each.firstChild) fillWith(each, TOOLS);
  if (written.length > 0) return;
  const holder: Movable | null = el.querySelector(single ? "kind-diff-file" : "kind-diff-summary");
  const before = holder?.querySelector(
    single ? ":scope > kind-diff-file-actions" : ":scope > kind-diff-summary-actions",
  );
  if (!holder || !before || !owned.has(before)) return;
  let tools = toolsOf.get(el);
  if (!tools) {
    tools = element(el, "kind-diff-tools");
    fillWith(tools, TOOLS);
    toolsOf.set(el, tools);
  }
  if (tools.nextSibling === before) return;
  // Keeps a focused toggle focused where the browser has it; `insertBefore` blurs it.
  if (holder.moveBefore && tools.isConnected) holder.moveBefore(tools, before);
  else holder.insertBefore(tools, before);
};

/**
 * `<kind-diff>` fills in its parts when it has no children: the summary, then a `kind-diff-file` for each file with
 * its lines. `files` and `threads` are properties. The `can-keep` and `can-undo` attributes offer Keep and Undo, which
 * fire `keep` and `undo` with the target as `detail.value`; listeners call `event.detail.waitUntil(promise)` to show
 * "Keeping…" until it settles. `can-comment` and `can-resolve` offer comments, as `comment` and `resolve` events.
 */
export function defineDiff(): void {
  if (customElements.get("kind-diff")) return;
  createParts(diffPrimitive, {
    root: {
      tag: "kind-diff",
      kinds: {
        canKeep: "boolean",
        canUndo: "boolean",
        canComment: "boolean",
        canEditComment: "boolean",
        canDeleteComment: "boolean",
        canResolve: "boolean",
        canLoadFile: "boolean",
      },
      events: { onLoadFile: "loadfile", onEditComment: "editcomment", onDeleteComment: "deletecomment" },
      defaults: { perChange: true, agentConfirm: true },
      // Without an attribute its callback is left out; with it, `@ui-sdk/web` fills it in with an event.
      // The handlers of a Change Review, which offer Keep and Undo without the attributes.
      properties: ["keepHandler", "undoHandler", "openHandler", "viewHandler"],
      options: (el) => {
        const {
          canKeep,
          canUndo,
          canComment,
          canEditComment,
          canDeleteComment,
          canResolve,
          canLoadFile,
          keepHandler,
          undoHandler,
          openHandler,
          viewHandler,
        } = el as KindDiffElement;
        return {
          ...(canKeep ? {} : { onKeep: undefined }),
          ...(canUndo ? {} : { onUndo: undefined }),
          ...(canComment ? {} : { onComment: undefined }),
          ...(canEditComment ? {} : { onEditComment: undefined }),
          ...(canDeleteComment ? {} : { onDeleteComment: undefined }),
          ...(canResolve ? {} : { onResolve: undefined }),
          ...(canLoadFile ? {} : { onLoadFile: undefined }),
          ...(keepHandler && { onKeep: keepHandler }),
          ...(undoHandler && { onUndo: undoHandler }),
          ...(openHandler && { onOpenChange: openHandler }),
          ...(viewHandler && { onViewChange: viewHandler }),
          messages: elementMessages(el),
        };
      },
      state: { view: { get: (api) => api.getView(), set: (api, view) => api.setView(view as DiffView) } },
      // The actions are getters, offered only while available, which a copied list of methods would freeze.
      api: [
        "setOpen",
        "expand",
        "setView",
        "writeComment",
        "submitComment",
        "reveal",
        "startComment",
        "pressFileComment",
      ],
      render: (el, instance) => {
        if (!el.firstElementChild) fillWith(el, DEFAULT_PARTS);
        const paint = () => {
          const state = instance.get() as DiffState;
          const own = (tag: string) => el.querySelector(tag);
          const summary = own("kind-diff-summary");
          if (summary && !summary.firstChild) fillWith(summary, DIFF_SUMMARY_PARTS);
          draw(own("kind-diff-summary-title"), state.summary.title, text);
          draw(
            own("kind-diff-summary-counts"),
            `${state.summary.added} ${state.summary.removed} ${state.summary.countsName}`,
            (part) =>
              counts(part, {
                added: state.summary.added > 0 ? `+${state.summary.added.toLocaleString("en-US")}` : "",
                removed:
                  state.summary.removed > 0 ? `\u2212${state.summary.removed.toLocaleString("en-US")}` : "",
                name: state.summary.countsName,
              }),
          );
          draw(own("kind-diff-summary-progress"), state.summary.progress, text);
          draw(own("kind-diff-summary-outcome"), state.summary.progress, text);
          const warning = state.t("cantBeUndone");
          draw(
            own("kind-diff-undo-all-question"),
            JSON.stringify([state.summary.question, warning]),
            (part) =>
              part.replaceChildren(
                `${state.summary.question} `,
                element(part, "span", { "data-diff-warning": "" }, warning),
              ),
          );
          draw(own("kind-diff-undo-all"), state.t("undoAll"), label);
          draw(own("kind-diff-keep-all"), state.t("keepAll"), label);
          draw(own("kind-diff-undo-all-cancel"), state.t("cancel"), label);
          draw(own("kind-diff-undo-all-confirm"), state.t("undoAll"), label);
          draw(own("kind-diff-summary-error"), state.allError, text);
          const list = own("kind-diff-list");
          if (list && (owned.has(list) || !list.firstElementChild)) {
            owned.add(list);
            place(list, state.paths, (path) => {
              const file = element(list, "kind-diff-file", { value: path });
              owned.add(file);
              fillWith(file, FILE_PARTS);
              return file;
            });
          }
          for (const file of el.querySelectorAll("kind-diff-file")) {
            if (!file.firstChild) {
              owned.add(file);
              fillWith(file, FILE_PARTS);
            }
            const path = file.getAttribute("value");
            if (path !== null && file.closest("kind-diff") === el)
              drawFile(file, path, state, instance.api as DiffApi, paint);
          }
          placeTools(el, state.single);
        };
        paint();
        const unsubscribe = instance.subscribe(paint);
        // A file a host writes after the Diff connects, as Change Review writes the one it shows, is filled in too.
        const arrivals = new MutationObserver((records) => {
          const arrived = records.some((record) =>
            [...record.addedNodes].some(
              (node) =>
                node instanceof Element &&
                (node.localName === "kind-diff-file" || node.querySelector("kind-diff-file") !== null),
            ),
          );
          if (arrived) paint();
        });
        arrivals.observe(el, { childList: true, subtree: true });
        return () => {
          unsubscribe();
          arrivals.disconnect();
        };
      },
    },
    summary: "kind-diff-summary",
    "summary-title": "kind-diff-summary-title",
    "summary-counts": "kind-diff-summary-counts",
    "summary-mark": "kind-diff-summary-mark",
    "summary-progress": "kind-diff-summary-progress",
    "summary-outcome": "kind-diff-summary-outcome",
    "summary-actions": "kind-diff-summary-actions",
    "undo-all": { tag: "kind-diff-undo-all", target: wrappedButton, display: "contents" },
    "keep-all": { tag: "kind-diff-keep-all", target: wrappedButton, display: "contents" },
    "undo-all-question": "kind-diff-undo-all-question",
    "undo-all-cancel": { tag: "kind-diff-undo-all-cancel", target: wrappedButton, display: "contents" },
    "undo-all-confirm": { tag: "kind-diff-undo-all-confirm", target: wrappedButton, display: "contents" },
    "summary-error": "kind-diff-summary-error",
    tools: "kind-diff-tools",
    "split-toggle": { tag: "kind-diff-split-toggle", target: wrappedButton, display: "contents" },
    "wrap-toggle": { tag: "kind-diff-wrap-toggle", target: wrappedButton, display: "contents" },
    "whitespace-toggle": { tag: "kind-diff-whitespace-toggle", target: wrappedButton, display: "contents" },
    list: "kind-diff-list",
    file: "kind-diff-file",
    "file-trigger": { tag: "kind-diff-file-trigger", target: wrappedButton, display: "contents" },
    "file-header-actions": "kind-diff-file-header-actions",
    "file-comment": { tag: "kind-diff-file-comment", target: wrappedButton, display: "contents" },
    "file-path": "kind-diff-file-path",
    "file-old-path": "kind-diff-file-old-path",
    "file-status": "kind-diff-file-status",
    "file-counts": "kind-diff-file-counts",
    "file-mark": "kind-diff-file-mark",
    "file-actions": "kind-diff-file-actions",
    "file-undo": { tag: "kind-diff-file-undo", target: wrappedButton, display: "contents" },
    "file-keep": { tag: "kind-diff-file-keep", target: wrappedButton, display: "contents" },
    "file-outcome": "kind-diff-file-outcome",
    "file-error": "kind-diff-file-error",
    "file-content": "kind-diff-file-content",
    "file-note": "kind-diff-file-note",
    viewport: "kind-diff-viewport",
    table: "kind-diff-table",
    head: "kind-diff-head",
    column: "kind-diff-column",
    change: "kind-diff-change",
    "change-title": "kind-diff-change-title",
    "change-undo": { tag: "kind-diff-change-undo", target: wrappedButton, display: "contents" },
    "change-keep": { tag: "kind-diff-change-keep", target: wrappedButton, display: "contents" },
    "change-outcome": "kind-diff-change-outcome",
    "change-error": "kind-diff-change-error",
    pair: "kind-diff-pair",
    line: "kind-diff-line",
    "old-number": "kind-diff-old-number",
    "new-number": "kind-diff-new-number",
    sign: "kind-diff-sign",
    code: "kind-diff-code",
    collapsed: { tag: "kind-diff-collapsed", target: wrappedButton, display: "contents" },
    "collapsed-text": "kind-diff-collapsed-text",
    "line-comment": { tag: "kind-diff-line-comment", target: wrappedButton, display: "contents" },
    thread: "kind-diff-thread",
    "thread-cell": "kind-diff-thread-cell",
    "thread-toggle": { tag: "kind-diff-thread-toggle", target: wrappedButton, display: "contents" },
    "thread-comments": "kind-diff-thread-comments",
    comment: "kind-diff-comment",
    "comment-edit": { tag: "kind-diff-comment-edit", target: wrappedButton, display: "contents" },
    "comment-delete": { tag: "kind-diff-comment-delete", target: wrappedButton, display: "contents" },
    "thread-reply": { tag: "kind-diff-thread-reply", target: wrappedButton, display: "contents" },
    "thread-resolve": { tag: "kind-diff-thread-resolve", target: wrappedButton, display: "contents" },
    composer: "kind-diff-composer",
    "composer-cell": "kind-diff-composer-cell",
    "composer-cancel": { tag: "kind-diff-composer-cancel", target: wrappedButton, display: "contents" },
    "composer-submit": { tag: "kind-diff-composer-submit", target: wrappedButton, display: "contents" },
  });
}

export type KindDiffEvents = {
  keep: CustomEvent<{ value: DiffTarget } & DiffActionDetails & Pick<UiActionDetail, "waitUntil">>;
  undo: CustomEvent<{ value: DiffTarget } & DiffActionDetails & Pick<UiActionDetail, "waitUntil">>;
  openchange: UiChangeEvent<string[], DiffOpenReason>;
  viewchange: UiChangeEvent<Required<DiffView>, DiffViewReason>;
  comment: CustomEvent<{ value: DiffCommentDraft } & DiffCommentDetails & Pick<UiActionDetail, "waitUntil">>;
  editcomment: CustomEvent<
    { value: DiffCommentEdit } & DiffCommentDetails & Pick<UiActionDetail, "waitUntil">
  >;
  deletecomment: CustomEvent<
    { value: DiffCommentTarget } & DiffCommentDetails & Pick<UiActionDetail, "waitUntil">
  >;
  resolve: CustomEvent<{ value: DiffResolveTarget } & DiffCommentDetails & Pick<UiActionDetail, "waitUntil">>;
  loadfile: CustomEvent<{ value: string } & Pick<UiActionDetail, "waitUntil">>;
};

export interface KindDiffElement
  extends UiElement<KindDiffEvents>,
    Pick<DiffOptions, "messages" | "labels">,
    AttributeProperties<typeof diffPrimitive, "api"> {
  canKeep: boolean;
  canUndo: boolean;
  canLoadFile: boolean;
  /** Offers comments, which fire `comment`; listeners call `event.detail.waitUntil(promise)`. */
  canComment: boolean;
  canEditComment: boolean;
  canDeleteComment: boolean;
  /** Offers Resolve and Reopen, which fire `resolve`. */
  canResolve: boolean;
  threads?: DiffOptions["threads"];
  /** Offers Keep without `can-keep`, called in place of the `keep` event, by a component the Diff sits in. */
  keepHandler?: DiffOptions["onKeep"];
  /** Offers Undo without `can-undo`, as `keepHandler` offers Keep. */
  undoHandler?: DiffOptions["onUndo"];
  /** Called in place of `openchange`, by a component the Diff sits in. */
  openHandler?: DiffOptions["onOpenChange"];
  /** Called in place of `viewchange`, by a component the Diff sits in. */
  viewHandler?: DiffOptions["onViewChange"];
  files?: DiffOptions["files"];
  highlight?: DiffOptions["highlight"];
  view?: DiffOptions["view"];
  defaultView?: DiffOptions["defaultView"];
  api: Pick<DiffApi, "setOpen" | "expand" | "setView" | "writeComment" | "submitComment">;
}

declare global {
  interface HTMLElementTagNameMap {
    "kind-diff": KindDiffElement;
    "kind-diff-line-comment": HTMLElement;
    "kind-diff-thread": HTMLElement;
    "kind-diff-thread-cell": HTMLElement;
    "kind-diff-thread-toggle": HTMLElement;
    "kind-diff-thread-comments": HTMLElement;
    "kind-diff-comment": HTMLElement;
    "kind-diff-thread-reply": HTMLElement;
    "kind-diff-thread-resolve": HTMLElement;
    "kind-diff-composer": HTMLElement;
    "kind-diff-composer-cell": HTMLElement;
    "kind-diff-composer-cancel": HTMLElement;
    "kind-diff-composer-submit": HTMLElement;
  }
}
