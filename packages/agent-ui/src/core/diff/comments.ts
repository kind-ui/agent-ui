import type { ActionDetails, announce, createFocusRecovery, PrimitiveContext } from "@ui-sdk/core";
import type { createInputController, InputController } from "@ui-sdk/core/input";
import type { DiffCommentAnchor, DiffThread } from "../../types/index.js";
import type { actionSource } from "../action-source.js";
import type { createListFocus } from "../list-focus.js";
import type { Translate } from "../messages.js";
import type { plainText } from "../words.js";
import type { DiffOptions, DiffState } from "./diff.js";
import type { DiffMessages } from "./messages.js";
import type { DiffRows } from "./rows.js";
import type { DiffAnchor, TableEntry } from "./table.js";

/** A comment on a file, on lines of one side, or in a thread. */
export type DiffCommentDraft = {
  path: string;
  /** The file's `id`, when it has one. */
  fileId?: string;
  /** The thread a reply is in. */
  threadId?: string;
  body: string;
} & DiffCommentAnchor;

export type DiffResolveTarget = { threadId: string; resolved: boolean };
export type DiffCommentTarget = { path: string; threadId: string; commentId: string };
export type DiffCommentEdit = DiffCommentTarget & { body: string };

/** What sent a comment or resolved a thread: a button, Mod+Enter, or a call to the api or an agent. */
export type DiffCommentDetails = ActionDetails & {
  reason: "comment-press" | "shortcut" | "resolve-press" | "imperative";
};

/** The lines a new comment is on. */
export type DiffSelection = { path: string; side: "old" | "new"; start: number; end: number };

export interface DiffThreadView {
  id: string;
  path: string;
  /** "Line 12", "Old lines 8 to 10". */
  title: string;
  /** "Resolved", "Outdated", "Resolving…" or "Reopening…"; else empty. */
  status: string;
  /** "2 comments". */
  count: string;
  resolved: boolean;
  /** Whether its line isn't in the diff, so it shows first in its file. */
  outdated: boolean;
  /** Whether only its title shows. Resolved threads start folded. */
  collapsed: boolean;
  /** Whether a resolve or reopen is waiting for the host. */
  working: boolean;
  /** "Couldn't resolve" after a call failed. */
  error: string;
  /** Its comments' keys. */
  comments: readonly string[];
}

export interface DiffCommentView {
  author: string;
  body: string;
  canEdit?: boolean;
  canDelete?: boolean;
  deleting?: boolean;
  error?: string;
}

export interface DiffComposerView {
  /** Its row's key. */
  key: string;
  path: string;
  /** The key of the thread a reply goes in. */
  thread: string | undefined;
  editing: boolean;
  /** "Comment on lines 8 to 10" or "Reply on line 9", which names the text box. */
  label: string;
  /** Whether nothing's written yet, so it can't be sent. */
  empty: boolean;
  working: boolean;
  /** "Couldn't add comment". */
  error: string;
}

export type DiffComposerInputState = {
  /** Pass it to the Textarea as its `controller`. */
  controller: InputController;
  /** What was written before, when it opens there again. */
  defaultValue: string;
  /** Names the Textarea: "Comment on lines 8 to 10". */
  label: string;
  placeholder: string;
  readOnly: boolean;
};

export interface CommentsHost {
  translate: () => Translate<DiffMessages>;
  context: PrimitiveContext<DiffOptions, DiffState, string>;
  /** A file's rows, threads and composer placed. */
  entries: (path: string) => readonly TableEntry[];
  /** Puts the threads and composer in state, and the rows they moved. */
  show: () => void;
  /** Scrolls a long file's row into the page. */
  reveal: (path: string, index: number) => void;
  destroyed: () => boolean;
  // Passed in rather than imported: a module both chunks import would split into a chunk of its own.
  announce: typeof announce;
  actionSource: typeof actionSource;
  plainText: typeof plainText;
  createInputController: typeof createInputController;
  createListFocus: typeof createListFocus;
  createFocusRecovery: typeof createFocusRecovery;
  /** Reads Diff's words for the current options. */
  t: () => Translate<DiffMessages>;
}

/** The lines a comment can sit on in an entry: a line of the old file, of the new one, or of both when unchanged. */
export function* entryAnchors(entry: TableEntry): Generator<DiffAnchor> {
  const old = entry.kind === "pair" ? entry.old : entry.row;
  const next = entry.kind === "pair" ? entry.new : entry.row;
  // New first, the side an unchanged line's comment button counts in.
  if (next?.newLine !== undefined && next.kind !== "remove" && !next.lines)
    yield { side: "new", line: next.newLine };
  if (old?.oldLine !== undefined && old.kind !== "add" && !old.lines)
    yield { side: "old", line: old.oldLine };
}

type Target = { path: string; thread?: string; edit?: string; file?: true };

const rangeOf = (thread: DiffThread): Omit<DiffSelection, "path"> | undefined =>
  thread.side === undefined
    ? undefined
    : { side: thread.side, start: thread.startLine ?? thread.line, end: thread.line };
const threadKey = (thread: DiffThread) => `${thread.path}#t:${thread.id}`;
const pathOf = (key: string) => key.slice(0, key.lastIndexOf("#"));
// Estimates until the rows are measured.
const heightOf = (thread: DiffThread, collapsed: boolean) =>
  collapsed ? 36 : 84 + 52 * thread.comments.length;
const COMPOSER_HEIGHT = 150;

// Each line's last row, by side and number: a removed line sits before the added one that replaced it.
const lineIndexes = new WeakMap<readonly TableEntry[], Map<string, number>>();
const findLine = (entries: readonly TableEntry[], side: string, line: number) => {
  let indexes = lineIndexes.get(entries);
  if (!indexes) {
    indexes = new Map();
    entries.forEach((entry, i) => {
      for (const anchor of entryAnchors(entry)) indexes?.set(`${anchor.side}${anchor.line}`, i);
    });
    lineIndexes.set(entries, indexes);
  }
  return indexes.get(`${side}${line}`) ?? -1;
};

/** Everything about comments, loaded once a Diff takes `threads` or `onComment`. */
export function createComments(host: CommentsHost) {
  const lineName = (lines: Omit<DiffSelection, "path"> | undefined) => {
    const t = host.translate();
    if (!lines) return t("file");
    const { side, start, end } = lines;
    const range = start === end ? t("line", { line: end }) : t("lines", { start, end });
    return side === "old" ? t("oldLineRange", { range }) : range;
  };
  const controller = host.createInputController();
  let composerElement: HTMLElement | undefined;
  let focusFrame = 0;
  let syncDraft = false;
  /** The Textarea may load after its row, so this waits for it, unless the person moves focus meanwhile. */
  const focusComposer = (el: HTMLElement) => {
    const root = el.getRootNode() as Document | ShadowRoot;
    const from = root.activeElement;
    let frames = 0;
    const focus = () => {
      if (!el.isConnected) return;
      const ready = el.querySelector(`[data-slot="textarea"]`);
      if (ready && syncDraft) {
        controller.setValue(text);
        syncDraft = false;
      }
      const now = root.activeElement;
      const moved = el.contains(now) || (now && now !== from && now !== el.ownerDocument.body);
      if (moved && !syncDraft) return;
      // The Textarea gets its data-slot as it attaches the controller; on web its element is in the page before.
      if (ready && !moved) {
        controller.focus();
        if (el.contains(root.activeElement)) return;
      }
      // About five seconds, for a Textarea that loads slowly or never.
      if (++frames < 300) focusFrame = requestAnimationFrame(focus);
    };
    cancelAnimationFrame(focusFrame);
    // A frame on, after Vue and Svelte have moved the row: moving a focused node drops its focus.
    focusFrame = requestAnimationFrame(focus);
  };
  let text = "";
  // Drafts closed unsent, by what they're on, so the composer opening there again brings them back.
  const drafts = new Map<string, string>();
  // Threads a person opened or folded against their default, until the host resolves or reopens them.
  const toggled = new Set<string>();
  const resolvedBefore = new Map<string, boolean>();
  // Each thread a resolve or reopen is waiting on, with what it asked for.
  const locks = new Map<string, boolean>();
  const errors = new Map<string, "resolveError" | "reopenError">();
  const deleting = new Set<string>();
  const deleteErrors = new Map<string, string>();
  const outdated = new Map<string, ReadonlySet<string>>();
  let target: Target | null = null;
  let selection: DiffSelection | null = null;
  // The line a range started from, which Shift extends from.
  let origin: number | undefined;
  let working = false;
  // Drafts whose comment the host hasn't settled, so a composer reopened on them can't send them again.
  const sendingDrafts = new Set<string>();
  // Comments, resolves and reopens the host hasn't settled.
  let sending = 0;
  let failed: "commentError" | "updateFailed" | undefined;
  let returnTo: string | undefined;
  // Moves on whenever a thread or the composer moves, opens or folds, so the files' rows are placed again.
  let version = 0;
  // What placing rows reads from the threads, so an update that changes none of it places nothing again.
  let placedThreads = "";
  const placed = new Map<
    string,
    { base: readonly TableEntry[]; loaded: boolean; numbers: boolean; version: number; entries: TableEntry[] }
  >();

  const threads = () => host.context.options().threads ?? [];
  const byKey = (key: string) => threads().find((thread) => threadKey(thread) === key);
  const byId = (id: string) => threads().find((thread) => thread.id === id);
  const findComment = (key: string) => {
    for (const thread of threads()) {
      const comment = thread.comments.find(({ id }) => `${threadKey(thread)}/${id}` === key);
      if (comment)
        return { thread, comment, target: { path: thread.path, threadId: thread.id, commentId: comment.id } };
    }
  };
  const isCollapsed = (thread: DiffThread) => (thread.resolved === true) !== toggled.has(threadKey(thread));
  const targetThread = () => (target?.thread === undefined ? undefined : byKey(target.thread));
  const range = () => {
    const thread = targetThread();
    return thread ? rangeOf(thread) : target?.file ? undefined : (selection ?? undefined);
  };
  const composerKey = () =>
    target &&
    (target.edit
      ? `${target.path}#edit:${encodeURIComponent(target.edit)}`
      : target.thread
        ? `${target.path}#r:${target.thread.slice(target.thread.lastIndexOf(":") + 1)}`
        : `${target.path}#composer`);
  const draftId = () => {
    const lines = range();
    return (
      target?.edit ??
      target?.thread ??
      (target && (lines ? `${target.path}#${lines.side}${lines.start}-${lines.end}` : `${target.path}#file`))
    );
  };

  const changed = () => {
    version++;
    host.show();
  };

  const saveDraft = () => {
    const id = draftId();
    if (!id) return;
    if (text.trim() === "") drafts.delete(id);
    else drafts.set(id, text);
  };

  /** Opens the composer, bringing back what was written there before. */
  const open = (next: Target, from: string, body = "") => {
    const before = composerKey();
    target = next;
    text = drafts.get(draftId() ?? "") ?? body;
    syncDraft = false;
    shownInput = undefined;
    // A composer that stays in the page holds its own text; one that's new starts from `defaultValue`.
    if (before === composerKey()) {
      controller.setValue(text);
      // It moved to other lines without a new row, so binding it won't focus it.
      if (composerElement) focusComposer(composerElement);
    }
    returnTo = from;
    working = sendingDrafts.has(draftId() ?? "");
    failed = undefined;
    changed();
  };

  const select = (path: string, side: "old" | "new", line: number, extend: boolean) => {
    if (extend && selection?.path === path && selection.side === side && origin !== undefined) {
      selection = { path, side, start: Math.min(origin, line), end: Math.max(origin, line) };
      return;
    }
    origin = line;
    selection = { path, side, start: line, end: line };
  };

  const detailsOf = (reason: DiffCommentDetails["reason"], event: Event | undefined): DiffCommentDetails => ({
    reason,
    source: host.actionSource(event, reason),
  });

  const track = (run: () => unknown): Promise<void> => {
    sending++;
    host.show();
    const sent = new Promise((resolve) => resolve(run()));
    const settle = () => {
      sending--;
      if (!host.destroyed()) host.show();
    };
    return sent.then(settle, (error) => {
      settle();
      throw error;
    });
  };

  const send = (draft: DiffCommentDraft, details: DiffCommentDetails): Promise<void> => {
    const handler = host.context.options().onComment;
    if (!handler) return Promise.reject(new Error("No onComment"));
    if (!host.context.store.get().paths.includes(draft.path)) {
      return Promise.reject(new Error(`No file ${draft.path} in the diff`));
    }
    return track(() => handler(draft, details));
  };

  const fileIdOf = (path: string) => {
    const id = host.context.options().files?.find((file) => file.path === path)?.id;
    return id === undefined ? {} : { fileId: id };
  };

  const draftOf = (
    lines: Omit<DiffSelection, "path"> | undefined,
    path: string,
    body: string,
    threadId?: string,
  ): DiffCommentDraft => ({
    path,
    ...fileIdOf(path),
    ...(lines && {
      side: lines.side,
      line: lines.end,
      ...(lines.start !== lines.end && { startLine: lines.start }),
    }),
    ...(threadId !== undefined && { threadId }),
    body,
  });

  const setResolved = (thread: DiffThread, resolved: boolean, event?: Event): Promise<void> | undefined => {
    const handler = host.context.options().onResolve;
    const key = threadKey(thread);
    if (!handler || locks.has(key) || (thread.resolved === true) === resolved) return undefined;
    locks.set(key, resolved);
    errors.delete(key);
    const details = detailsOf(event ? "resolve-press" : "imperative", event);
    sending++;
    host.show();
    const sent = new Promise((resolve) => resolve(handler({ threadId: thread.id, resolved }, details))).then(
      () => undefined,
    );
    sent.then(
      () => {
        sending--;
        if (!host.destroyed()) host.show();
      },
      () => {
        sending--;
        if (host.destroyed()) return;
        if (locks.get(key) !== resolved) return host.show();
        locks.delete(key);
        const error = resolved ? "resolveError" : "reopenError";
        errors.set(key, error);
        host.show();
        host.announce(host.translate()(error), { priority: "polite" });
      },
    );
    return sent;
  };

  /**
   * Arrow keys between the lines' comment buttons, through rows that aren't drawn: Up and Down along the file,
   * Left and Right between the sides of a split row. With Shift, the lines between join the selection.
   */
  const move = (event: KeyboardEvent, from: string): string | undefined => {
    if (event.altKey || event.ctrlKey || event.metaKey) return undefined;
    const [base, side] = from.split("|") as [string, "old" | "new" | undefined];
    const path = pathOf(base);
    const entries = host.entries(path);
    const index = entries.findIndex((entry) => entry.key === base);
    const on = (entry: TableEntry, wanted: string | undefined) => {
      for (const anchor of entryAnchors(entry))
        if (wanted === undefined || anchor.side === wanted) return anchor;
      return undefined;
    };
    let to: { key: string; index: number } | undefined;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const other = event.key === "ArrowLeft" ? "old" : "new";
      const entry = entries[index];
      if (!side || !entry) return undefined;
      if (side !== other && on(entry, other)) to = { key: `${base}|${other}`, index };
    } else {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step === undefined) return undefined;
      for (let i = index + step; i >= 0 && i < entries.length; i += step) {
        const entry = entries[i] as TableEntry;
        if ((entry.kind === "line" || entry.kind === "pair") && !entry.row?.lines && on(entry, side)) {
          to = { key: side ? `${entry.key}|${side}` : entry.key, index: i };
          break;
        }
      }
    }
    if (!to) return from;
    host.reveal(path, to.index);
    if (event.shiftKey) {
      const wanted = selection?.path === path ? selection.side : side;
      const start = on(entries[index] as TableEntry, wanted);
      const end = on(entries[to.index] as TableEntry, start?.side);
      if (start && end) {
        if (selection?.path !== path || selection.side !== start.side)
          select(path, start.side, start.line, false);
        select(path, end.side, end.line, true);
        if (target && !target.thread && !target.file) target = { path };
        changed();
      }
    }
    return to.key;
  };

  const { context } = host;
  // The same object while the composer stays, or its Textarea would render each time.
  let shownInput: DiffComposerInputState | undefined;
  const closeComposer = () => {
    saveDraft();
    if (target && !target.thread) selection = null;
    target = null;
    text = "";
    failed = undefined;
    changed();
  };

  return {
    /** One Tab stop for the lines' comment buttons. */
    lineFocus: host.createListFocus<DiffState, { value?: string }>(context, {
      slot: "line-comment",
      key: "focusedLine",
      move: (event, { from }) => move(event, from.key),
    }),
    /** From the composer back to the line or Reply it opened from. */
    composerRecovery: host.createFocusRecovery<{ value?: string }>({
      fallback: ({ key }) =>
        context.element("comment-edit", returnTo ?? "") ??
        context.element("line-comment", returnTo ?? "") ??
        context.element("file-comment", returnTo ?? "") ??
        context.element("thread-reply", returnTo ?? "") ??
        context.element("thread-toggle", returnTo ?? "") ??
        context.element("viewport", pathOf(key)),
    }),
    /** From Resolve to its thread's title, when the thread folds. */
    threadRecovery: host.createFocusRecovery<{ value?: string }>({
      fallback: ({ key }) => context.element("thread-toggle", key),
    }),
    /** Moves focus into the composer as it opens. */
    bindComposer: (el: HTMLElement) => {
      composerElement = el;
      focusComposer(el);
      return () => {
        cancelAnimationFrame(focusFrame);
        if (composerElement === el) composerElement = undefined;
      };
    },
    /** The Textarea's props. */
    input: (): DiffComposerInputState => {
      const composer = host.context.store.get().composer;
      const label = composer?.label ?? "";
      const placeholder = host.translate()("commentPlaceholder");
      const readOnly = composer?.working === true;
      if (
        shownInput?.label !== label ||
        shownInput.readOnly !== readOnly ||
        shownInput.placeholder !== placeholder
      ) {
        shownInput = { controller, defaultValue: text, label, placeholder, readOnly };
      }
      return shownInput;
    },

    /** Follows the host's threads: a resolve it reported unlocks, and its thread folds or opens. */
    update: () => {
      const words: string[] = [];
      for (const [key, resolved] of locks) {
        const thread = byKey(key);
        if (thread && (thread.resolved === true) !== resolved) continue;
        locks.delete(key);
        if (thread)
          words.push(
            host.translate()(resolved ? "resolvedRange" : "reopenedRange", {
              range: lineName(rangeOf(thread)),
            }),
          );
      }
      for (const thread of threads()) {
        const key = threadKey(thread);
        const resolved = thread.resolved === true;
        if (resolvedBefore.has(key) && resolvedBefore.get(key) !== resolved) toggled.delete(key);
        resolvedBefore.set(key, resolved);
      }
      if (target?.thread) {
        const edit = target.edit && findComment(target.edit);
        if (
          !targetThread() ||
          (target.edit && (!edit || !edit.comment.canEdit || !context.options().onEditComment))
        ) {
          target = null;
          version++;
        }
      }
      if (words.length > 0) host.announce(words.join(". "), { priority: "polite" });
      const placing = threads()
        .map(
          (thread) =>
            `${threadKey(thread)} ${thread.side}${thread.line} ${isCollapsed(thread)} ${thread.comments.length}`,
        )
        .join("\n");
      if (placing !== placedThreads) {
        placedThreads = placing;
        version++;
      }
    },

    /** The keys of a file's folded runs that hold a thread's line, which show their lines. */
    runs: (path: string, source: DiffRows): ReadonlySet<string> => {
      const wanted = new Set(
        threads()
          .filter((thread) => thread.path === path && thread.side !== undefined)
          .map((thread) => `${thread.side}${thread.line}`),
      );
      const keys = new Set<string>();
      if (wanted.size === 0) return keys;
      for (const row of [...source.hunks.flatMap((hunk) => hunk.gap), ...source.end]) {
        if (row.lines?.some((line) => wanted.has(`old${line.oldLine}`) || wanted.has(`new${line.newLine}`))) {
          keys.add(row.key);
        }
      }
      return keys;
    },

    /** A file's rows with each thread under its line, the composer under its lines, and outdated threads first. */
    place: (
      path: string,
      base: readonly TableEntry[],
      loaded: boolean,
      numbers: boolean,
    ): readonly TableEntry[] => {
      const known = placed.get(path);
      if (
        known?.base === base &&
        known.loaded === loaded &&
        known.numbers === numbers &&
        known.version === version
      )
        return known.entries;
      const after = new Map<number, TableEntry[]>();
      const stale = new Set<string>();
      const add = (index: number, entry: TableEntry) =>
        after.set(index, [...(after.get(index) ?? []), entry]);
      const key = composerKey();
      const composer: TableEntry = { key: key ?? "", kind: "composer", where: "", size: COMPOSER_HEIGHT };
      for (const thread of threads()) {
        if (thread.path !== path) continue;
        const index =
          loaded && numbers && thread.side !== undefined ? findLine(base, thread.side, thread.line) : -1;
        const keyOfThread = threadKey(thread);
        if (loaded && index < 0 && thread.side !== undefined) stale.add(keyOfThread);
        add(index, {
          key: keyOfThread,
          kind: "thread",
          where: "",
          size: heightOf(thread, isCollapsed(thread)),
        });
        if (target?.thread === keyOfThread) add(index, composer);
      }
      if (target?.path === path && !target.thread) {
        const lines = range();
        add(lines ? findLine(base, lines.side, lines.end) : -1, composer);
      }
      outdated.set(path, stale);
      const entries = [
        ...(after.get(-1) ?? []),
        ...base.flatMap((entry, i) => [entry, ...(after.get(i) ?? [])]),
      ];
      placed.set(path, { base, loaded, numbers, version, entries });
      return entries;
    },

    /** The indexes of the first and last row of the lines a comment is being written on, and the side they're on. */
    selected: (path: string, entries: readonly TableEntry[]) => {
      if (selection?.path !== path) return undefined;
      const end = findLine(entries, selection.side, selection.end);
      const first = findLine(entries, selection.side, selection.start);
      // A first line folded away leaves the lines still drawn.
      return end < 0 ? undefined : { start: first < 0 ? end : first, end, side: selection.side };
    },

    /** The threads, their comments and the composer, for state. */
    views: () => {
      const views: Record<string, DiffThreadView> = {};
      const comments: Record<string, DiffCommentView> = {};
      for (const thread of threads()) {
        const key = threadKey(thread);
        const resolving = locks.get(key);
        const resolved = thread.resolved === true;
        const stale = outdated.get(thread.path)?.has(key) === true;
        const status =
          resolving === true
            ? host.translate()("resolving")
            : resolving === false
              ? host.translate()("reopening")
              : resolved
                ? host.translate()("resolved")
                : stale
                  ? host.translate()("outdated")
                  : "";
        const error = errors.get(key);
        const lines = rangeOf(thread);
        const t = host.translate();
        const title = !lines
          ? t("fileComment")
          : lines.start === lines.end
            ? t(lines.side === "old" ? "threadOldLine" : "threadLine", { line: lines.end })
            : t(lines.side === "old" ? "threadOldLines" : "threadLines", {
                start: lines.start,
                end: lines.end,
              });
        views[key] = {
          id: thread.id,
          path: thread.path,
          title,
          status,
          count: host.translate()("comments", { count: thread.comments.length }),
          resolved,
          outdated: stale,
          collapsed: isCollapsed(thread),
          working: resolving !== undefined,
          error: error ? host.translate()(error) : "",
          comments: thread.comments.map((comment) => `${key}/${comment.id}`),
        };
        for (const comment of thread.comments) {
          const commentKey = `${key}/${comment.id}`;
          const { onEditComment, onDeleteComment } = host.context.options();
          comments[commentKey] = {
            author: comment.author?.name ?? "",
            body: comment.body,
            canEdit: Boolean(onEditComment && comment.canEdit),
            canDelete: Boolean(onDeleteComment && comment.canDelete),
            deleting: deleting.has(commentKey) || sendingDrafts.has(commentKey),
            error: deleteErrors.get(commentKey) ?? "",
          };
        }
      }
      const lines = range();
      const key = composerKey();
      const composer: DiffComposerView | null =
        target && key
          ? {
              key,
              path: target.path,
              thread: target.thread,
              editing: target.edit !== undefined,
              label: target.edit
                ? host.translate()("editComment")
                : host.translate()(target.thread ? "replyOn" : "commentOn", { range: lineName(lines) }),
              empty: text.trim() === "",
              working,
              error: failed ? host.translate()(failed) : "",
            }
          : null;
      return { threads: views, comments, composer };
    },

    /** Opens the composer on a line, or with Shift, on the lines from where the range started. */
    pressLine: (key: string, event?: Pick<KeyboardEvent, "shiftKey">) => {
      const line = host.context.store.get().lines[key];
      if (!line?.anchor || !host.context.options().onComment) return;
      const path = pathOf(key.split("|")[0] as string);
      const number = selection && (selection.side === "new" ? line.newLine : line.oldLine);
      saveDraft();
      // Lines picked with Shift and the arrows, before any composer, are the ones a press comments on.
      if (event?.shiftKey && selection?.path === path && typeof number === "number") {
        select(path, selection.side, number, true);
      } else if (target || !line.selected) select(path, line.anchor.side, line.anchor.line, false);
      open({ path }, key);
    },

    /** Opens the composer on a line of a file, by its number on one side. Returns whether the line is in the table. */
    pressAt: (path: string, side: "old" | "new", line: number) => {
      if (!host.context.options().onComment) return false;
      const entries = host.entries(path);
      const index = entries.findIndex((entry) =>
        [...entryAnchors(entry)].some((anchor) => anchor.side === side && anchor.line === line),
      );
      const entry = entries[index];
      if (!entry) return false;
      saveDraft();
      select(path, side, line, false);
      open({ path }, entry.kind === "pair" ? `${entry.key}|${side}` : entry.key);
      host.reveal(path, index);
      return true;
    },

    /** Escape on a line: forgets lines selected without a composer open. */
    clearSelection: () => {
      if (!selection || (target && !target.thread)) return false;
      selection = null;
      changed();
      return true;
    },

    openReply: (key: string) => {
      const thread = byKey(key);
      if (!thread || !host.context.options().onComment) return;
      saveDraft();
      open({ path: thread.path, thread: key }, key);
    },
    pressFile: (path: string) => {
      if (!host.context.options().onComment) return;
      saveDraft();
      selection = null;
      open({ path, file: true }, path);
      host.reveal(path, 0);
    },
    openEdit: (key: string) => {
      const entry = findComment(key);
      if (
        !entry?.comment.canEdit ||
        !host.context.options().onEditComment ||
        deleting.has(key) ||
        sendingDrafts.has(key)
      )
        return;
      saveDraft();
      selection = null;
      open({ path: entry.thread.path, thread: threadKey(entry.thread), edit: key }, key, entry.comment.body);
    },
    deleteComment: (key: string, event?: Event) => {
      const entry = findComment(key);
      const handler = host.context.options().onDeleteComment;
      if (
        !entry?.comment.canDelete ||
        !handler ||
        deleting.has(key) ||
        sendingDrafts.has(key) ||
        target?.edit === key
      )
        return;
      deleting.add(key);
      deleteErrors.delete(key);
      track(() => handler(entry.target, detailsOf(event ? "comment-press" : "imperative", event))).then(
        () => {
          deleting.delete(key);
          if (host.destroyed()) return;
          host.show();
          host.announce(host.t()("commentDeleted"), { priority: "polite" });
        },
        () => {
          deleting.delete(key);
          if (host.destroyed()) return;
          const message = host.t()("deleteFailed");
          deleteErrors.set(key, message);
          host.show();
          host.announce(message, { priority: "polite" });
        },
      );
    },

    /** Closes the composer, keeping what's written for when it opens there again. */
    closeComposer,

    /** Closes the composer and throws away what's written. */
    cancelComment: () => {
      text = "";
      closeComposer();
    },

    writeComment: (value: string, sync = true) => {
      if (!target || working) return;
      const wasEmpty = text.trim() === "";
      text = value;
      if (sync) {
        if (shownInput) shownInput.defaultValue = value;
        if (composerElement?.querySelector(`[data-slot="textarea"]`)) controller.setValue(value);
        else syncDraft = true;
      }
      if (wasEmpty !== (text.trim() === "")) host.show();
    },

    commentText: () => text,

    submitComment: (event?: Event, shortcut = false) => {
      const lines = range();
      if (!target || working || text.trim() === "" || !context.store.get().open.includes(target.path)) return;
      const thread = targetThread();
      const sent = target;
      const edit = sent.edit ? findComment(sent.edit) : undefined;
      const onEdit = host.context.options().onEditComment;
      if (sent.edit && (!edit?.comment.canEdit || !onEdit)) return;
      const id = draftId();
      working = true;
      failed = undefined;
      if (id) sendingDrafts.add(id);
      host.show();
      const reason = shortcut ? "shortcut" : event ? "comment-press" : "imperative";
      const details = detailsOf(reason, event);
      const body = text;
      (edit && onEdit
        ? track(() => onEdit({ ...edit.target, body }, details))
        : send(draftOf(lines, sent.path, body, thread?.id), details)
      ).then(
        () => {
          if (id) sendingDrafts.delete(id);
          if (host.destroyed()) return;
          if (id) drafts.delete(id);
          if (target !== sent && draftId() !== id) {
            host.show();
            return;
          }
          if (!thread) selection = null;
          target = null;
          working = false;
          text = "";
          changed();
          host.announce(host.translate()(edit ? "commentUpdated" : thread ? "replyAdded" : "commentAdded"), {
            priority: "polite",
          });
        },
        () => {
          if (id) sendingDrafts.delete(id);
          if (host.destroyed()) return;
          if (target !== sent && draftId() !== id) {
            host.show();
            return;
          }
          working = false;
          failed = edit ? "updateFailed" : "commentError";
          host.show();
          host.announce(host.translate()(failed), { priority: "polite" });
        },
      );
    },

    toggleThread: (key: string) => {
      if (toggled.has(key)) toggled.delete(key);
      else toggled.add(key);
      changed();
    },

    resolveThread: (key: string, event?: Event) => {
      const thread = byKey(key);
      if (thread) setResolved(thread, !thread.resolved, event);
    },

    comment: (path: string, side: "old" | "new", line: number, body: string, startLine?: number) =>
      send(
        draftOf({ side, start: startLine ?? line, end: line }, path, body),
        detailsOf("imperative", undefined),
      ),

    reply: (threadId: string, body: string) => {
      const thread = byId(threadId);
      if (!thread) return Promise.reject(new Error(`No thread ${threadId}`));
      return send(draftOf(rangeOf(thread), thread.path, body, threadId), detailsOf("imperative", undefined));
    },

    resolve: (threadId: string) => {
      const thread = byId(threadId);
      return thread && setResolved(thread, true);
    },

    reopen: (threadId: string) => {
      const thread = byId(threadId);
      return thread && setResolved(thread, false);
    },

    /** Whether a comment, resolve or reopen waits on the host. */
    pending: () => sending > 0,

    /** Whether there's a thread, or one resolved or not. */
    hasThreads: (resolved?: boolean) =>
      threads().some((thread) => resolved === undefined || (thread.resolved === true) === resolved),

    /** Each thread for agents, as "a.ts, line 12: the first comment". */
    items: () =>
      threads().map((thread) => ({
        value: thread.id,
        label: host.plainText(
          `${thread.path}, ${lineName(rangeOf(thread))}: ${thread.comments[0]?.body ?? ""}`,
        ),
      })),
  };
}

export type Comments = ReturnType<typeof createComments>;
