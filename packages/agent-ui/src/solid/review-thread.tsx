import { reviewThreadPrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, omit, Show } from "solid-js";
import { withMessages } from "./internal/messages.js";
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

/**
 * A review comment thread on its own: its title, its comments, Reply and Resolve, and the box a reply or an edit is
 * written in. The same thread Diff draws under a line. To arrange the parts yourself, pass children or use
 * `ReviewThreadRoot`.
 */
export function ReviewThread(props: ReviewThreadProps) {
  return (
    <Root {...omit(props, "children")}>
      {props.children ?? (
        <>
          <ReviewThreadToggle />
          <ReviewThreadComments />
          <ReviewThreadError />
          <ReviewThreadComposer />
          <ReviewThreadActions />
        </>
      )}
    </Root>
  );
}

/** The bare root, for arranging the parts yourself. */
export const ReviewThreadRoot = Root;

export type ReviewThreadToggleProps = ComponentProps<typeof parts.Toggle>;

/** Its title, its status and "2 comments", which opens and folds it, unless you pass children. */
export function ReviewThreadToggle(props: ReviewThreadToggleProps) {
  return (
    <parts.Toggle {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <span data-review-thread-title="">{state.title}</span>
            <Show when={state.status}>
              <span data-review-thread-status="">{state.status}</span>
            </Show>
            <span data-review-thread-count="">{state.count}</span>
          </>
        ))}
    </parts.Toggle>
  );
}

export type ReviewThreadCommentsProps = ComponentProps<typeof parts.Comments>;

/** A `ReviewThreadComment` for each comment, while it's open, unless you pass children. */
export function ReviewThreadComments(props: ReviewThreadCommentsProps) {
  return (
    <parts.Comments {...omit(props, "children")}>
      {props.children ??
        ((state) => <For each={state.comments}>{(key) => <ReviewThreadComment value={key} />}</For>)}
    </parts.Comments>
  );
}

export type ReviewThreadCommentProps = ComponentProps<typeof parts.Comment>;

/** Its author's name, its text as Markdown, and Edit and Delete when it allows them, unless you pass children. */
export function ReviewThreadComment(props: ReviewThreadCommentProps) {
  return (
    <parts.Comment {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <Show when={state.author}>
              <span data-review-thread-author="">{state.author}</span>
            </Show>
            <Markdown data-review-thread-body="" source={state.body} />
            <Show when={state.canEdit || state.canDelete}>
              <div data-review-thread-comment-actions="">
                <ReviewThreadCommentEdit />
                <ReviewThreadCommentDelete />
              </div>
            </Show>
            <Show when={state.error}>
              <span data-review-thread-error="">{state.error}</span>
            </Show>
          </>
        ))}
    </parts.Comment>
  );
}

export type ReviewThreadCommentEditProps = ComponentProps<typeof parts.CommentEdit>;

/** "Edit", for a comment with `canEdit` while `onEditComment` is set, unless you pass children. */
export function ReviewThreadCommentEdit(props: ReviewThreadCommentEditProps) {
  return (
    <parts.CommentEdit {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.CommentEdit>
  );
}

export type ReviewThreadCommentDeleteProps = ComponentProps<typeof parts.CommentDelete>;

/** "Delete", for a comment with `canDelete` while `onDeleteComment` is set, unless you pass children. */
export function ReviewThreadCommentDelete(props: ReviewThreadCommentDeleteProps) {
  return (
    <parts.CommentDelete {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.CommentDelete>
  );
}

export type ReviewThreadErrorProps = ComponentProps<typeof parts.Error>;

/** "Couldn't resolve", after a resolve or reopen failed, unless you pass children. */
export function ReviewThreadError(props: ReviewThreadErrorProps) {
  return <parts.Error {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.Error>;
}

export type ReviewThreadActionsProps = ComponentProps<typeof parts.Actions>;

/** Reply and Resolve, while it's open, unless you pass children. */
export function ReviewThreadActions(props: ReviewThreadActionsProps) {
  return (
    <parts.Actions {...omit(props, "children")}>
      {props.children ?? (
        <>
          <ReviewThreadReply />
          <ReviewThreadResolve />
        </>
      )}
    </parts.Actions>
  );
}

export type ReviewThreadReplyProps = ComponentProps<typeof parts.Reply>;

/** "Reply", which opens the reply box, while `onReply` is set, unless you pass children. */
export function ReviewThreadReply(props: ReviewThreadReplyProps) {
  return <parts.Reply {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.Reply>;
}

export type ReviewThreadResolveProps = ComponentProps<typeof parts.Resolve>;

/** "Resolve" or "Reopen", while `onResolve` is set, unless you pass children. */
export function ReviewThreadResolve(props: ReviewThreadResolveProps) {
  return (
    <parts.Resolve {...omit(props, "children")}>{props.children ?? ((state) => state.text)}</parts.Resolve>
  );
}

export type ReviewThreadComposerProps = ComponentProps<typeof parts.Composer>;

/** The box a reply or an edit is written in, its error, Cancel and Reply, unless you pass children. */
export function ReviewThreadComposer(props: ReviewThreadComposerProps) {
  return (
    <parts.Composer {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <Show when={state.input}>
              {(input) => (
                <KindTextarea
                  controller={input().controller}
                  defaultValue={input().defaultValue}
                  readonly={input().readOnly}
                  aria-label={input().label}
                  placeholder={input().placeholder}
                  rows={3}
                />
              )}
            </Show>
            <Show when={state.composer?.error}>
              {(error) => <span data-review-thread-error="">{error()}</span>}
            </Show>
            <span data-review-thread-composer-actions="">
              <ReviewThreadComposerCancel />
              <ReviewThreadComposerSubmit />
            </span>
          </>
        ))}
    </parts.Composer>
  );
}

export type ReviewThreadComposerCancelProps = ComponentProps<typeof parts.ComposerCancel>;

/** "Cancel", which closes the box and drops what's written, unless you pass children. */
export function ReviewThreadComposerCancel(props: ReviewThreadComposerCancelProps) {
  return (
    <parts.ComposerCancel {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.ComposerCancel>
  );
}

export type ReviewThreadComposerSubmitProps = ComponentProps<typeof parts.ComposerSubmit>;

/** "Reply", or "Save" while editing, "Sending…" while waiting. Mod+Enter sends too. Unless you pass children. */
export function ReviewThreadComposerSubmit(props: ReviewThreadComposerSubmitProps) {
  return (
    <parts.ComposerSubmit {...omit(props, "children")}>
      {props.children ?? ((state) => state.text)}
    </parts.ComposerSubmit>
  );
}
