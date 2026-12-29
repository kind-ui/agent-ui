import {
  type ReviewCommentView,
  type ReviewThreadComposerView,
  type ReviewThreadInputState,
  reviewThreadPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h, type Slot, type SlotsType } from "vue";
import { useMessages, withMessages, withProvided } from "./internal/messages.js";
import { KindTextarea } from "./internal/textarea.js";
import { Markdown } from "./markdown.js";

const parts = createParts(reviewThreadPrimitive, {
  root: "section",
  toggle: "button",
  comments: "ul",
  comment: "li",
  "comment-edit": "button",
  "comment-delete": "button",
  error: "p",
  actions: "div",
  reply: "button",
  resolve: "button",
  composer: "div",
  "composer-cancel": "button",
  "composer-submit": "button",
});

// A part that fills an empty default slot from its state.
const withDefault = <Part>(part: Part, name: string, fill: (state: never) => unknown) =>
  defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () =>
        h(part as never, attrs, {
          ...slots,
          default: slots.default ?? (({ state }: { state: never }) => fill(state)),
        });
    },
  }) as unknown as Part;

type Text = { text: string };
const text = (state: Text) => state.text;

/** The bare root, for arranging the parts yourself. */
export const ReviewThreadRoot = withMessages(parts.Root, "ReviewThreadRoot");

/** Its title, its status and "2 comments", which opens and folds it, unless you fill the default slot. */
export const ReviewThreadToggle = withDefault(
  parts.Toggle,
  "ReviewThreadToggle",
  (state: { title: string; status: string; count: string }) => [
    h("span", { "data-review-thread-title": "" }, state.title),
    state.status ? h("span", { "data-review-thread-status": "" }, state.status) : null,
    h("span", { "data-review-thread-count": "" }, state.count),
  ],
);

/** "Edit", for a comment with `canEdit` while `on-edit-comment` is set, unless you fill the default slot. */
export const ReviewThreadCommentEdit = withDefault(parts.CommentEdit, "ReviewThreadCommentEdit", text);

/** "Delete", for a comment with `canDelete` while `on-delete-comment` is set, unless you fill the default slot. */
export const ReviewThreadCommentDelete = withDefault(parts.CommentDelete, "ReviewThreadCommentDelete", text);

/** Its author's name, its text as Markdown, and Edit and Delete when it allows them, unless you fill the default slot. */
export const ReviewThreadComment = withDefault(
  parts.Comment,
  "ReviewThreadComment",
  (state: ReviewCommentView) => [
    state.author ? h("span", { "data-review-thread-author": "" }, state.author) : null,
    h(Markdown, { "data-review-thread-body": "", source: state.body }),
    state.canEdit || state.canDelete
      ? h("div", { "data-review-thread-comment-actions": "" }, [
          h(ReviewThreadCommentEdit),
          h(ReviewThreadCommentDelete),
        ])
      : null,
    state.error ? h("span", { "data-review-thread-error": "" }, state.error) : null,
  ],
);

/** A `ReviewThreadComment` for each comment, while it's open, unless you fill the default slot. */
export const ReviewThreadComments = withDefault(
  parts.Comments,
  "ReviewThreadComments",
  (state: { comments: readonly string[] }) =>
    state.comments.map((key) => h(ReviewThreadComment, { key, value: key })),
);

/** "Couldn't resolve", after a resolve or reopen failed, unless you fill the default slot. */
export const ReviewThreadError = withDefault(parts.Error, "ReviewThreadError", text);

/** "Reply", which opens the reply box, while `on-reply` is set, unless you fill the default slot. */
export const ReviewThreadReply = withDefault(parts.Reply, "ReviewThreadReply", text);

/** "Resolve" or "Reopen", while `on-resolve` is set, unless you fill the default slot. */
export const ReviewThreadResolve = withDefault(parts.Resolve, "ReviewThreadResolve", text);

/** Reply and Resolve, while it's open, unless you fill the default slot. */
export const ReviewThreadActions = withDefault(parts.Actions, "ReviewThreadActions", () => [
  h(ReviewThreadReply),
  h(ReviewThreadResolve),
]);

/** "Cancel", which closes the box and drops what's written, unless you fill the default slot. */
export const ReviewThreadComposerCancel = withDefault(
  parts.ComposerCancel,
  "ReviewThreadComposerCancel",
  text,
);

/** "Reply", or "Save" while editing, "Sending…" while waiting, unless you fill the default slot. */
export const ReviewThreadComposerSubmit = withDefault(
  parts.ComposerSubmit,
  "ReviewThreadComposerSubmit",
  text,
);

/** The box a reply or an edit is written in, its error, Cancel and Reply, unless you fill the default slot. */
export const ReviewThreadComposer = withDefault(
  parts.Composer,
  "ReviewThreadComposer",
  (state: { composer: ReviewThreadComposerView | null; input: ReviewThreadInputState | undefined }) => {
    const { input } = state;
    return [
      input &&
        h(KindTextarea, {
          controller: input.controller,
          defaultValue: input.defaultValue,
          readOnly: input.readOnly,
          "aria-label": input.label,
          placeholder: input.placeholder,
          rows: 3,
        }),
      state.composer?.error ? h("span", { "data-review-thread-error": "" }, state.composer.error) : null,
      h("span", { "data-review-thread-composer-actions": "" }, [
        h(ReviewThreadComposerCancel),
        h(ReviewThreadComposerSubmit),
      ]),
    ];
  },
);

/**
 * A review comment thread on its own: its title, its comments, Reply and Resolve, and the box a reply or an edit is
 * written in. The same thread Diff draws under a line. To arrange the parts yourself, fill the default slot or use
 * `ReviewThreadRoot`.
 */
export const ReviewThread = defineComponent({
  name: "ReviewThread",
  inheritAttrs: false,
  slots: Object as SlotsType<{ default?: Slot; render?: Slot }>,
  setup(_, { attrs, slots }) {
    const messages = useMessages();
    return () =>
      h(parts.Root, withProvided(attrs, messages), {
        render: slots.render,
        default:
          slots.default ??
          (() => [
            h(ReviewThreadToggle),
            h(ReviewThreadComments),
            h(ReviewThreadError),
            h(ReviewThreadComposer),
            h(ReviewThreadActions),
          ]),
      });
  },
}) as unknown as typeof parts.Root;
