"use client";

import { reviewThreadPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";
import { useMessages, withMessages } from "./internal/messages.js";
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
const Root = withMessages(parts.Root);

export type ReviewThreadProps = ComponentProps<typeof parts.Root>;

const DEFAULT_PARTS = (
  <>
    <ReviewThreadToggle />
    <ReviewThreadComments />
    <ReviewThreadError />
    <ReviewThreadComposer />
    <ReviewThreadActions />
  </>
);

/**
 * A review comment thread on its own: its title, its comments, Reply and Resolve, and the box a reply or an edit is
 * written in. The same thread Diff draws under a line, for a thread about a file, a message or anything else. To
 * arrange the parts yourself, pass children or use `ReviewThreadRoot`.
 */
export function ReviewThread({ children = DEFAULT_PARTS, ...props }: ReviewThreadProps) {
  const messages = useMessages();
  return (
    <parts.Root {...props} messages={props.messages ?? messages}>
      {children}
    </parts.Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const ReviewThreadRoot = Root;

export type ReviewThreadToggleProps = ComponentProps<typeof parts.Toggle>;
const DEFAULT_TOGGLE_CHILDREN: ReviewThreadToggleProps["children"] = ({ title, status, count }) => (
  <>
    <span data-review-thread-title="">{title}</span>
    {status && <span data-review-thread-status="">{status}</span>}
    <span data-review-thread-count="">{count}</span>
  </>
);

/** Its title, its status and "2 comments", which opens and folds it, unless you pass children. */
export function ReviewThreadToggle({
  children = DEFAULT_TOGGLE_CHILDREN,
  ...props
}: ReviewThreadToggleProps) {
  return <parts.Toggle {...props}>{children}</parts.Toggle>;
}

export type ReviewThreadCommentsProps = ComponentProps<typeof parts.Comments>;
const DEFAULT_COMMENTS_CHILDREN: ReviewThreadCommentsProps["children"] = ({ comments }) =>
  comments.map((key) => <ReviewThreadComment key={key} value={key} />);

/** A `ReviewThreadComment` for each comment, while it's open, unless you pass children. */
export function ReviewThreadComments({
  children = DEFAULT_COMMENTS_CHILDREN,
  ...props
}: ReviewThreadCommentsProps) {
  return <parts.Comments {...props}>{children}</parts.Comments>;
}

export type ReviewThreadCommentProps = ComponentProps<typeof parts.Comment>;
const DEFAULT_COMMENT_CHILDREN: ReviewThreadCommentProps["children"] = ({
  author,
  body,
  canEdit,
  canDelete,
  error,
}) => (
  <>
    {author && <span data-review-thread-author="">{author}</span>}
    <Markdown data-review-thread-body="" source={body} />
    {(canEdit || canDelete) && (
      <div data-review-thread-comment-actions="">
        <ReviewThreadCommentEdit />
        <ReviewThreadCommentDelete />
      </div>
    )}
    {error && <span data-review-thread-error="">{error}</span>}
  </>
);

/** Its author's name, its text as Markdown, and Edit and Delete when it allows them, unless you pass children. */
export function ReviewThreadComment({
  children = DEFAULT_COMMENT_CHILDREN,
  ...props
}: ReviewThreadCommentProps) {
  return <parts.Comment {...props}>{children}</parts.Comment>;
}

export type ReviewThreadCommentEditProps = ComponentProps<typeof parts.CommentEdit>;
const DEFAULT_EDIT_CHILDREN: ReviewThreadCommentEditProps["children"] = ({ text }) => text;

/** "Edit", for a comment with `canEdit` while `onEditComment` is set, unless you pass children. */
export function ReviewThreadCommentEdit({
  children = DEFAULT_EDIT_CHILDREN,
  ...props
}: ReviewThreadCommentEditProps) {
  return <parts.CommentEdit {...props}>{children}</parts.CommentEdit>;
}

export type ReviewThreadCommentDeleteProps = ComponentProps<typeof parts.CommentDelete>;
const DEFAULT_DELETE_CHILDREN: ReviewThreadCommentDeleteProps["children"] = ({ text }) => text;

/** "Delete", for a comment with `canDelete` while `onDeleteComment` is set, unless you pass children. */
export function ReviewThreadCommentDelete({
  children = DEFAULT_DELETE_CHILDREN,
  ...props
}: ReviewThreadCommentDeleteProps) {
  return <parts.CommentDelete {...props}>{children}</parts.CommentDelete>;
}

export type ReviewThreadErrorProps = ComponentProps<typeof parts.Error>;
const DEFAULT_ERROR_CHILDREN: ReviewThreadErrorProps["children"] = ({ text }) => text;

/** "Couldn't resolve", after a resolve or reopen failed, unless you pass children. */
export function ReviewThreadError({ children = DEFAULT_ERROR_CHILDREN, ...props }: ReviewThreadErrorProps) {
  return <parts.Error {...props}>{children}</parts.Error>;
}

export type ReviewThreadActionsProps = ComponentProps<typeof parts.Actions>;
const DEFAULT_ACTIONS_CHILDREN = (
  <>
    <ReviewThreadReply />
    <ReviewThreadResolve />
  </>
);

/** Reply and Resolve, while it's open, unless you pass children. */
export function ReviewThreadActions({
  children = DEFAULT_ACTIONS_CHILDREN,
  ...props
}: ReviewThreadActionsProps) {
  return <parts.Actions {...props}>{children}</parts.Actions>;
}

export type ReviewThreadReplyProps = ComponentProps<typeof parts.Reply>;
const DEFAULT_REPLY_CHILDREN: ReviewThreadReplyProps["children"] = ({ text }) => text;

/** "Reply", which opens the reply box, while `onReply` is set, unless you pass children. */
export function ReviewThreadReply({ children = DEFAULT_REPLY_CHILDREN, ...props }: ReviewThreadReplyProps) {
  return <parts.Reply {...props}>{children}</parts.Reply>;
}

export type ReviewThreadResolveProps = ComponentProps<typeof parts.Resolve>;
const DEFAULT_RESOLVE_CHILDREN: ReviewThreadResolveProps["children"] = ({ text }) => text;

/** "Resolve" or "Reopen", while `onResolve` is set, unless you pass children. */
export function ReviewThreadResolve({
  children = DEFAULT_RESOLVE_CHILDREN,
  ...props
}: ReviewThreadResolveProps) {
  return <parts.Resolve {...props}>{children}</parts.Resolve>;
}

export type ReviewThreadComposerProps = ComponentProps<typeof parts.Composer>;
const DEFAULT_COMPOSER_CHILDREN: ReviewThreadComposerProps["children"] = ({ composer, input }) => (
  <>
    {input && (
      <KindTextarea
        controller={input.controller}
        defaultValue={input.defaultValue}
        readOnly={input.readOnly}
        aria-label={input.label}
        placeholder={input.placeholder}
        rows={3}
      />
    )}
    {composer?.error && <span data-review-thread-error="">{composer.error}</span>}
    <span data-review-thread-composer-actions="">
      <ReviewThreadComposerCancel />
      <ReviewThreadComposerSubmit />
    </span>
  </>
);

/** The box a reply or an edit is written in, its error, Cancel and Reply, unless you pass children. */
export function ReviewThreadComposer({
  children = DEFAULT_COMPOSER_CHILDREN,
  ...props
}: ReviewThreadComposerProps) {
  return <parts.Composer {...props}>{children}</parts.Composer>;
}

export type ReviewThreadComposerCancelProps = ComponentProps<typeof parts.ComposerCancel>;
const DEFAULT_CANCEL_CHILDREN: ReviewThreadComposerCancelProps["children"] = ({ text }) => text;

/** "Cancel", which closes the box and drops what's written, unless you pass children. */
export function ReviewThreadComposerCancel({
  children = DEFAULT_CANCEL_CHILDREN,
  ...props
}: ReviewThreadComposerCancelProps) {
  return <parts.ComposerCancel {...props}>{children}</parts.ComposerCancel>;
}

export type ReviewThreadComposerSubmitProps = ComponentProps<typeof parts.ComposerSubmit>;
const DEFAULT_SUBMIT_CHILDREN: ReviewThreadComposerSubmitProps["children"] = ({ text }) => text;

/** "Reply", or "Save" while editing, "Sending…" while waiting. Mod+Enter sends too. Unless you pass children. */
export function ReviewThreadComposerSubmit({
  children = DEFAULT_SUBMIT_CHILDREN,
  ...props
}: ReviewThreadComposerSubmitProps) {
  return <parts.ComposerSubmit {...props}>{children}</parts.ComposerSubmit>;
}
