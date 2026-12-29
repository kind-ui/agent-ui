import {
  type ActionDetails,
  announce,
  createFocusRecovery,
  type FocusRecovery,
  prepareAnnouncements,
  type SlotDefinition,
} from "@ui-sdk/core";
import { createInputController, type InputController } from "@ui-sdk/core/input";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { DiffComment, ReviewThread } from "../../types/index.js";
import { actionSource } from "../action-source.js";
import { definePrimitive } from "../define-primitive.js";
import { type LabelOptions, type Translate, translatorFor } from "../messages.js";
import type { MotionMode } from "../motion/index.js";
import { createPendingAction } from "../pending.js";
import { composerKey, SUBMIT_SHORTCUT, submitText, threadButton, threadStatus } from "./base.js";
import { REVIEW_THREAD_MESSAGES, type ReviewThreadMessages } from "./messages.js";

/** What sent a reply, an edit, a delete or a resolve: a button, Mod+Enter, or a call to the api or an agent. */
export type ReviewThreadDetails = ActionDetails & {
  reason: "reply-press" | "shortcut" | "resolve-press" | "delete-press" | "imperative";
};

export type ReviewThreadOptions = LabelOptions<ReviewThreadMessages> & {
  /** The thread: its comments, whether it's resolved, and a `title` that says what it's about. */
  thread?: ReviewThread | undefined;
  /**
   * Offers Reply. Called with the reply's text; add it to `thread.comments`. A rejected promise keeps the reply
   * open with its text and shows "Couldn't add reply".
   */
  onReply?: ((body: string, details: ReviewThreadDetails) => unknown) | undefined;
  /** Offers Resolve and Reopen. It stays locked until you change `thread.resolved`. */
  onResolve?: ((resolved: boolean, details: ReviewThreadDetails) => unknown) | undefined;
  /** Saves an edited body for a comment with `canEdit`. Update `thread.comments` with the result. */
  onEditComment?:
    | ((edit: { commentId: string; body: string }, details: ReviewThreadDetails) => unknown)
    | undefined;
  /** Deletes a comment with `canDelete`. Remove it from `thread.comments` on success. */
  onDeleteComment?: ((commentId: string, details: ReviewThreadDetails) => unknown) | undefined;
  /**
   * Motion for its parts: `"reduced"` or `"none"` turns transitions down or off. Also follows `prefers-reduced-motion`.
   * @default "auto"
   */
  motion?: MotionMode | undefined;
};

export interface ReviewCommentView {
  author: string;
  body: string;
  canEdit: boolean;
  canDelete: boolean;
  deleting: boolean;
  error: string;
}

export interface ReviewThreadComposerView {
  /** The comment being edited, else a reply. */
  editing: string | undefined;
  /** Names the text box: "Reply to Line 12" or "Edit comment". */
  label: string;
  empty: boolean;
  error: string;
}

export type ReviewThreadInputState = {
  /** Pass it to the Textarea as its `controller`. */
  controller: InputController;
  /** The text it opens with: the comment's, when editing. */
  defaultValue: string;
  /** Names the Textarea. */
  label: string;
  placeholder: string;
  readOnly: boolean;
};

export interface ReviewThreadState {
  t: Translate<ReviewThreadMessages>;
  title: string;
  /** "2 comments". */
  count: string;
  /** "Resolved", "Resolving…" or "Reopening…"; else empty. */
  status: string;
  resolved: boolean;
  /** Whether only its title shows. A resolved thread starts folded. */
  collapsed: boolean;
  /** What a resolve or reopen waiting for the host asked for. */
  resolving: boolean | null;
  /** "Couldn't resolve" after a call failed. */
  error: string;
  /** The comments' ids, in order. */
  order: readonly string[];
  comments: Readonly<Record<string, ReviewCommentView>>;
  /** The open reply or edit: one at a time. */
  composer: ReviewThreadComposerView | null;
  /** Whether a reply or an edit is waiting for the host. */
  sending: boolean;
  canReply: boolean;
  canResolve: boolean;
  motion: MotionMode;
}

export type ReviewThreadApi = {
  /** Opens or folds it. */
  setCollapsed: (collapsed: boolean) => void;
  /** Opens the reply box. Offered while `onReply` is set and nothing's being written. */
  readonly openReply: (() => void) | undefined;
  /** Sends a reply. Offered while `onReply` is set and nothing's being sent. */
  readonly reply: ((body: string) => Promise<void>) | undefined;
  /** Resolves it. Offered while `onResolve` is set and it's open. */
  readonly resolve: (() => Promise<void>) | undefined;
  /** Reopens it. Offered while `onResolve` is set and it's resolved. */
  readonly reopen: (() => Promise<void>) | undefined;
  /** Opens it. Offered while it's folded. */
  readonly expand: (() => void) | undefined;
  /** Folds it. Offered while it's open. */
  readonly collapse: (() => void) | undefined;
  /** Internal: the parts' handlers. */
  internal: {
    input: () => ReviewThreadInputState;
    toggle: () => void;
    write: (value: string) => void;
    submit: (event?: Event, shortcut?: boolean) => void;
    close: () => void;
    edit: (commentId: string) => void;
    remove: (commentId: string, event?: Event) => void;
    pressResolve: (event?: Event) => void;
    bindComposer: (el: HTMLElement) => () => void;
    composerRecovery: FocusRecovery;
    resolveRecovery: FocusRecovery;
  };
};

type Slot<
  Props extends BaseSlotProps = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<ReviewThreadState, ReviewThreadApi, Props, Public>;
type Text = { text: string };
type FromComment = { value?: string } & BaseSlotProps;

type ReviewThreadSlots = {
  root: Slot;
  toggle: Slot<BaseSlotProps, { title: string; status: string; count: string }>;
  comments: Slot<BaseSlotProps, { comments: readonly string[] }>;
  comment: Slot<FromComment, ReviewCommentView>;
  "comment-edit": Slot<FromComment, Text>;
  "comment-delete": Slot<FromComment, Text>;
  error: Slot<BaseSlotProps, Text>;
  actions: Slot;
  reply: Slot<BaseSlotProps, Text>;
  resolve: Slot<BaseSlotProps, Text>;
  composer: Slot<
    BaseSlotProps,
    { composer: ReviewThreadComposerView | null; input: ReviewThreadInputState | undefined }
  >;
  "composer-cancel": Slot<BaseSlotProps, Text>;
  "composer-submit": Slot<BaseSlotProps, Text>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ReviewThreadPrimitive = ReturnType<
  typeof definePrimitive<ReviewThreadOptions, ReviewThreadState, ReviewThreadApi, ReviewThreadSlots>
>;

const EMPTY: ReviewThread = { id: "", comments: [] };
const threadOf = (options: ReviewThreadOptions) => options.thread ?? EMPTY;

const sameView = (a: ReviewCommentView | undefined, b: ReviewCommentView) =>
  a !== undefined &&
  a.author === b.author &&
  a.body === b.body &&
  a.canEdit === b.canEdit &&
  a.canDelete === b.canDelete &&
  a.deleting === b.deleting &&
  a.error === b.error;

/** The comments by id, keeping each view's object while it doesn't change, so its part renders nothing. */
const commentViews = (
  comments: readonly DiffComment[],
  options: ReviewThreadOptions,
  before: Readonly<Record<string, ReviewCommentView>>,
  deleting: ReadonlySet<string>,
  errors: ReadonlyMap<string, string>,
) => {
  const views: Record<string, ReviewCommentView> = {};
  for (const comment of comments) {
    const view: ReviewCommentView = {
      author: comment.author?.name ?? "",
      body: comment.body,
      canEdit: comment.canEdit === true && options.onEditComment !== undefined,
      canDelete: comment.canDelete === true && options.onDeleteComment !== undefined,
      deleting: deleting.has(comment.id),
      error: errors.get(comment.id) ?? "",
    };
    const known = before[comment.id];
    views[comment.id] = known && sameView(known, view) ? known : view;
  }
  return views;
};

const sameOrder = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

const presentation = (options: ReviewThreadOptions, resolving: boolean | null = null) => {
  const t = translatorFor(REVIEW_THREAD_MESSAGES, options);
  const thread = threadOf(options);
  const resolved = thread.resolved === true;
  return {
    t,
    title: thread.title ?? t("label"),
    count: t("comments", { count: thread.comments.length }),
    status: threadStatus(t, { resolving: resolving ?? undefined, resolved }),
    resolved,
    canReply: options.onReply !== undefined,
    canResolve: options.onResolve !== undefined,
    motion: options.motion ?? "auto",
  };
};

/**
 * A review thread on its own, outside a Diff: its title, its comments, Reply, Resolve and Reopen, and editing and
 * deleting comments. It shares its words, buttons and keys with the threads Diff draws under its lines.
 */
export const reviewThreadPrimitive: ReviewThreadPrimitive = definePrimitive<
  ReviewThreadOptions,
  ReviewThreadState,
  ReviewThreadApi,
  ReviewThreadSlots
>({
  name: "kind-review-thread",
  options: {
    thread: "value",
    onReply: "action",
    onResolve: "action",
    onEditComment: "action",
    onDeleteComment: "action",
    motion: "string",
    messages: "value",
    labels: "value",
  },
  state: (options) => {
    const thread = threadOf(options);
    return {
      ...presentation(options),
      collapsed: thread.resolved === true,
      resolving: null,
      error: "",
      order: thread.comments.map((comment) => comment.id),
      comments: commentViews(thread.comments, options, {}, new Set(), new Map()),
      composer: null,
      sending: false,
    };
  },
  controlled: ["collapsed", "resolved", "sending"],
  api: (context) => {
    const { store } = context;
    const controller = createInputController();
    const deleting = new Set<string>();
    const deleteErrors = new Map<string, string>();
    const pendingSend = createPendingAction(context, { state: "sending" });
    let text = "";
    let returnTo: string | undefined;
    let threadId = threadOf(context.options()).id;
    let resolvedBefore = threadOf(context.options()).resolved === true;
    let destroyed = false;
    context.onDestroy(() => {
      destroyed = true;
    });
    const t = () => store.get().t;

    /** Writes the thread's words and comments into state, after an options change or a call settles. */
    const show = () => {
      const options = context.options();
      const thread = threadOf(options);
      const before = store.get();
      const order = thread.comments.map((comment) => comment.id);
      const composer = before.composer;
      const editing = composer?.editing;
      const editable = editing === undefined || thread.comments.some((c) => c.id === editing && c.canEdit);
      store.set({
        ...presentation(options, before.resolving),
        order: sameOrder(before.order, order) ? before.order : order,
        comments: commentViews(thread.comments, options, before.comments, deleting, deleteErrors),
        // A reply closes once Reply is gone; an edit once its comment can't be edited.
        ...(composer &&
          ((editing === undefined && !options.onReply) || (editing !== undefined && !editable)) && {
            composer: null,
          }),
      });
    };

    context.onOptions((options) => {
      const thread = threadOf(options);
      const resolved = thread.resolved === true;
      // A new thread starts over.
      if (thread.id !== threadId) {
        threadId = thread.id;
        resolvedBefore = resolved;
        deleting.clear();
        deleteErrors.clear();
        pendingSend.release();
        text = "";
        store.set({ resolving: null, error: "", composer: null, collapsed: resolved });
      } else if (resolved !== resolvedBefore) {
        // The host resolved or reopened it: a resolve it was waiting on unlocks, and it folds or opens.
        resolvedBefore = resolved;
        const asked = store.get().resolving;
        if (asked === resolved) {
          announce(t()(resolved ? "resolvedThread" : "reopenedThread"), { priority: "polite" });
        }
        store.set({ resolving: null, error: "", collapsed: resolved });
      } else if (store.get().resolving === resolved) {
        store.set({ resolving: null });
      }
      show();
    });

    const detailsOf = (
      reason: ReviewThreadDetails["reason"],
      event: Event | undefined,
    ): ReviewThreadDetails => ({
      reason,
      source: actionSource(event, reason),
    });

    const open = (editing: string | undefined, body: string, from: string) => {
      text = body;
      returnTo = from;
      controller.setValue(body);
      const label = editing === undefined ? t()("replyTo", { title: store.get().title }) : t()("editComment");
      store.set({
        collapsed: false,
        composer: { editing, label, empty: body.trim() === "", error: "" },
      });
    };

    const close = () => {
      if (store.get().sending) return;
      text = "";
      store.set({ composer: null });
    };

    const send = (event: Event | undefined, shortcut: boolean): Promise<void> | undefined => {
      const { composer } = store.get();
      const options = context.options();
      if (!composer || text.trim() === "") return undefined;
      const body = text;
      const reason = shortcut ? "shortcut" : event ? "reply-press" : "imperative";
      const details = detailsOf(reason, event);
      const editing = composer.editing;
      const call =
        editing === undefined
          ? options.onReply && (() => options.onReply?.(body, details))
          : options.onEditComment && (() => options.onEditComment?.({ commentId: editing, body }, details));
      if (!call) return undefined;
      const run = pendingSend.run(call, {
        settle: (outcome) => {
          const current = store.get().composer;
          if (outcome === "done") return { composer: null };
          return current
            ? { composer: { ...current, error: t()(editing === undefined ? "replyError" : "updateFailed") } }
            : {};
        },
      });
      if (!run) return undefined;
      return run.then((outcome) => {
        if (outcome === "done") {
          text = "";
          announce(t()(editing === undefined ? "replyAdded" : "commentUpdated"), { priority: "polite" });
        }
        if (outcome === "failed") throw new Error("Reply failed");
      });
    };

    const reply = (body: string) => {
      if (!context.options().onReply) return Promise.reject(new Error("No onReply"));
      if (store.get().composer?.editing === undefined) {
        open(undefined, body, "reply");
      } else return Promise.reject(new Error("An edit is open"));
      text = body;
      return send(undefined, false) ?? Promise.reject(new Error("Nothing to send"));
    };

    const setResolved = (resolved: boolean, event?: Event): Promise<void> | undefined => {
      const handler = context.options().onResolve;
      const state = store.get();
      if (!handler || state.resolving !== null || state.resolved === resolved) return undefined;
      store.set({
        resolving: resolved,
        error: "",
        status: threadStatus(t(), { resolving: resolved, resolved }),
      });
      const details = detailsOf(event ? "resolve-press" : "imperative", event);
      return new Promise((resolve) => resolve(handler(resolved, details))).then(
        () => undefined,
        (error) => {
          if (destroyed || store.get().resolving !== resolved) throw error;
          const words = t()(resolved ? "resolveError" : "reopenError");
          store.set({ resolving: null, error: words });
          show();
          announce(words, { priority: "polite" });
          throw error;
        },
      );
    };

    const remove = (commentId: string, event?: Event) => {
      const handler = context.options().onDeleteComment;
      const view = store.get().comments[commentId];
      if (!handler || !view?.canDelete || deleting.has(commentId)) return;
      deleting.add(commentId);
      deleteErrors.delete(commentId);
      show();
      const details = detailsOf(event ? "delete-press" : "imperative", event);
      new Promise((resolve) => resolve(handler(commentId, details))).then(
        () => {
          deleting.delete(commentId);
          if (destroyed) return;
          show();
          announce(t()("commentDeleted"), { priority: "polite" });
        },
        () => {
          deleting.delete(commentId);
          if (destroyed) return;
          deleteErrors.set(commentId, t()("deleteFailed"));
          show();
          announce(t()("deleteFailed"), { priority: "polite" });
        },
      );
    };

    const setCollapsed = (collapsed: boolean) => {
      if (store.get().collapsed === collapsed) return;
      store.set({ collapsed, ...(collapsed && !store.get().sending && { composer: null }) });
    };

    // The Textarea's props: the same object while they don't change, or it would render each time.
    let shownInput: ReviewThreadInputState | undefined;
    const input = (): ReviewThreadInputState => {
      const { composer, sending } = store.get();
      const label = composer?.label ?? "";
      const placeholder = t()("placeholder");
      if (
        shownInput?.label !== label ||
        shownInput.readOnly !== sending ||
        shownInput.placeholder !== placeholder ||
        shownInput.defaultValue !== text
      ) {
        shownInput = { controller, defaultValue: text, label, placeholder, readOnly: sending };
      }
      return shownInput;
    };

    let focusFrame = 0;
    context.onDestroy(() => {
      if (focusFrame) cancelAnimationFrame(focusFrame);
    });

    return {
      setCollapsed,
      get openReply() {
        const { canReply, composer } = store.get();
        return canReply && !composer ? () => open(undefined, "", "reply") : undefined;
      },
      get reply() {
        const { canReply, sending } = store.get();
        return canReply && !sending ? reply : undefined;
      },
      get resolve() {
        const { canResolve, resolved, resolving } = store.get();
        return canResolve && !resolved && resolving === null
          ? () => setResolved(true) ?? Promise.resolve()
          : undefined;
      },
      get reopen() {
        const { canResolve, resolved, resolving } = store.get();
        return canResolve && resolved && resolving === null
          ? () => setResolved(false) ?? Promise.resolve()
          : undefined;
      },
      get expand() {
        return store.get().collapsed ? () => setCollapsed(false) : undefined;
      },
      get collapse() {
        return store.get().collapsed ? undefined : () => setCollapsed(true);
      },
      internal: {
        input,
        toggle: () => setCollapsed(!store.get().collapsed),
        write: (value) => {
          const composer = store.get().composer;
          if (!composer || store.get().sending) return;
          text = value;
          const empty = value.trim() === "";
          if (empty !== composer.empty) store.set({ composer: { ...composer, empty } });
        },
        submit: (event, shortcut = false) => {
          void send(event, shortcut)?.catch(() => {});
        },
        close,
        edit: (commentId) => {
          const comment = threadOf(context.options()).comments.find((c) => c.id === commentId);
          if (!comment?.canEdit || !context.options().onEditComment || store.get().sending) return;
          open(commentId, comment.body, commentId);
        },
        remove,
        pressResolve: (event) => {
          void setResolved(!store.get().resolved, event)?.catch(() => {});
        },
        bindComposer: (el) => {
          // The Textarea may load after its part, so this waits for it, unless the person moves focus meanwhile.
          const root = el.getRootNode() as Document | ShadowRoot;
          const from = root.activeElement;
          let frames = 0;
          const focus = () => {
            if (!el.isConnected) return;
            const now = root.activeElement;
            if (el.contains(now) || (now && now !== from && now !== el.ownerDocument.body)) return;
            if (el.querySelector(`[data-slot="textarea"]`)) {
              controller.focus();
              if (el.contains(root.activeElement)) return;
            }
            if (++frames < 300) focusFrame = requestAnimationFrame(focus);
          };
          cancelAnimationFrame(focusFrame);
          focusFrame = requestAnimationFrame(focus);
          return () => cancelAnimationFrame(focusFrame);
        },
        composerRecovery: createFocusRecovery({
          fallback: () =>
            (returnTo === "reply" ? undefined : context.element("comment-edit", returnTo)) ??
            context.element("reply") ??
            context.element("toggle"),
        }),
        resolveRecovery: createFocusRecovery({ fallback: () => context.element("toggle") }),
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
      attrs: (state) => ({
        "aria-label": state.title,
        "data-review-thread-part": "root",
        "data-resolved": state.resolved ? "" : undefined,
        "data-collapsed": state.collapsed ? "" : undefined,
        "data-motion": state.motion,
      }),
      bind: (el) => prepareAnnouncements(el.ownerDocument),
    }),
    toggle: slot<BaseSlotProps, { title: string; status: string; count: string }>({
      role: "button",
      focus: "native",
      press: ({ api }) => api.internal.toggle(),
      state: (state) => ({ title: state.title, status: state.status, count: state.count }),
      attrs: (state) => ({
        type: "button",
        "aria-expanded": state.collapsed ? "false" : "true",
        "data-review-thread-part": "toggle",
      }),
    }),
    comments: slot<BaseSlotProps, { comments: readonly string[] }>({
      role: "list",
      present: (state) => !state.collapsed,
      state: (state) => ({ comments: state.order }),
      attrs: () => ({ "data-review-thread-part": "comments" }),
    }),
    comment: slot<FromComment, ReviewCommentView>({
      props: { value: "string" },
      role: "listitem",
      state: (state, { key }) =>
        state.comments[key] ?? {
          author: "",
          body: "",
          canEdit: false,
          canDelete: false,
          deleting: false,
          error: "",
        },
      attrs: (state, { key }) => ({
        "data-review-thread-part": "comment",
        "data-deleting": state.comments[key]?.deleting ? "" : undefined,
      }),
    }),
    "comment-edit": slot<FromComment, Text>({
      props: { value: { kind: "string", from: "comment" } },
      role: "button",
      focus: "native",
      present: (state, { key }) => state.comments[key]?.canEdit === true,
      press: ({ api, key }) => api.internal.edit(key),
      state: (state) => ({ text: state.t("edit") }),
      attrs: (state, { key }) => ({
        ...threadButton("ghost", state.comments[key]?.deleting === true || state.sending),
        "data-review-thread-part": "comment-edit",
      }),
    }),
    "comment-delete": slot<FromComment, Text>({
      props: { value: { kind: "string", from: "comment" } },
      role: "button",
      focus: "native",
      present: (state, { key }) => state.comments[key]?.canDelete === true,
      press: ({ api, key }, event) => api.internal.remove(key, event),
      state: (state) => ({ text: state.t("delete") }),
      attrs: (state, { key }) => ({
        ...threadButton("ghost", state.comments[key]?.deleting === true),
        "data-review-thread-part": "comment-delete",
      }),
    }),
    error: slot<BaseSlotProps, Text>({
      present: (state) => state.error !== "",
      state: (state) => ({ text: state.error }),
      attrs: () => ({ "data-review-thread-part": "error" }),
    }),
    actions: slot({
      present: (state) => !state.collapsed && (state.canReply || state.canResolve),
      attrs: () => ({ "data-review-thread-part": "actions" }),
    }),
    reply: slot<BaseSlotProps, Text>({
      role: "button",
      focus: "native",
      present: (state) => state.canReply && !state.collapsed && state.composer === null,
      press: ({ api }) => api.openReply?.(),
      state: (state) => ({ text: state.t("reply") }),
      attrs: () => ({ ...threadButton("ghost"), "data-review-thread-part": "reply" }),
    }),
    resolve: slot<BaseSlotProps, Text>({
      role: "button",
      focus: "native",
      present: (state) => state.canResolve && !state.collapsed,
      press: ({ api }, event) => api.internal.pressResolve(event),
      state: (state) => ({ text: state.t(state.resolved ? "reopen" : "resolve") }),
      attrs: (state) => ({
        ...threadButton("ghost", state.resolving !== null),
        "data-review-thread-part": "resolve",
      }),
      bind: (el, part) => part.api.internal.resolveRecovery.bind(el, part),
    }),
    composer: slot<
      BaseSlotProps,
      { composer: ReviewThreadComposerView | null; input: ReviewThreadInputState | undefined }
    >({
      present: (state) => state.composer !== null && !state.collapsed,
      state: (state, { api }) => ({
        composer: state.composer,
        input: state.composer ? api.internal.input() : undefined,
      }),
      attrs: (state) => ({
        "data-review-thread-part": "composer",
        "data-working": state.sending ? "" : undefined,
      }),
      on: {
        input: (event, { api }) => {
          if (event.target instanceof HTMLTextAreaElement) api.internal.write(event.target.value);
        },
        keydown: (event, { api }) => {
          const action = composerKey(event);
          if (action === "submit") api.internal.submit(event, true);
          else if (action === "close") api.internal.close();
        },
      },
      bind: (el, part) => {
        const unbindFocus = part.api.internal.bindComposer(el);
        const unbindRecovery = part.api.internal.composerRecovery.bind(el, part);
        return () => {
          unbindFocus();
          unbindRecovery();
        };
      },
    }),
    "composer-cancel": slot<BaseSlotProps, Text>({
      role: "button",
      focus: "native",
      press: ({ api }) => api.internal.close(),
      state: (state) => ({ text: state.t("cancel") }),
      attrs: () => ({ ...threadButton("ghost"), "data-review-thread-part": "composer-cancel" }),
    }),
    "composer-submit": slot<BaseSlotProps, Text>({
      role: "button",
      focus: "native",
      press: ({ api }, event) => api.internal.submit(event),
      state: (state) => ({
        text: submitText(
          state.t,
          { working: state.sending, editing: state.composer?.editing !== undefined },
          state.t("reply"),
        ),
      }),
      attrs: (state) => ({
        ...threadButton("primary", !state.composer || state.composer.empty || state.sending),
        "aria-keyshortcuts": SUBMIT_SHORTCUT,
        "data-review-thread-part": "composer-submit",
      }),
    }),
  }),
  agent: { actions: ["reply", "resolve", "reopen", "expand", "collapse"] },
});
