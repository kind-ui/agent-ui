"use client";

import {
  conversationPrimitive,
  type FollowController,
  followJumpPrimitive,
  followMinimapPrimitive,
} from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import { type ComponentProps, memo } from "react";
import { withMessages } from "./internal/messages.js";

const conversation = createParts(conversationPrimitive, {
  root: "div",
  viewport: "div",
  content: "div",
  row: "div",
  jump: "button",
  empty: "div",
  "empty-title": "div",
  "empty-description": "div",
  skeleton: "div",
  loading: "div",
  error: "div",
  "error-icon": "span",
  "error-text": "div",
  retry: "button",
  marks: "div",
  mark: "span",
  "turn-rail": "div",
  minimap: "div",
  "turn-mark": "button",
  earlier: "div",
  "new-since": "div",
});

/** Pass `controller={createConversationController()}` (from `@kind-ui/agent-ui/core`) to scroll it from outside. */
export const Conversation = withMessages(conversation.Root);
export const ConversationViewport = conversation.Viewport;
/**
 * With `virtualize`, render rows from its state, keyed by index so each measurement stays with its row:
 * `{({ rows }) => rows.map((row) => <ConversationRow key={row.index} value={row.key} index={row.index} …/>)}`.
 */
export const ConversationContent = conversation.Content;
export const ConversationRow = conversation.Row;
const FollowJump = createParts(followJumpPrimitive, { root: "button" }).Root;
export const FollowMinimap = createParts(followMinimapPrimitive, { root: "div" }).Root;
export const conversationJumpPart = conversation.Jump;

/** Render without children. Pass a controller to use the button outside a Conversation. */
export const ConversationJump = /* @__PURE__ */ memo(function ConversationJump({
  controller,
  ...props
}: ComponentProps<typeof conversation.Jump> & { controller?: FollowController }) {
  return controller ? (
    <FollowJump {...props} followController={controller}>
      {({ label }) => label}
    </FollowJump>
  ) : (
    <conversation.Jump {...props} />
  );
});
export const ConversationEmpty = conversation.Empty;
export const ConversationEmptyTitle = conversation.EmptyTitle;
export const ConversationEmptyDescription = conversation.EmptyDescription;

export type ConversationSkeletonProps = ComponentProps<typeof conversation.Skeleton>;

/** Three placeholder rows while `status` is `"loading"`, unless you pass children. Hidden from assistive technology. */
export function ConversationSkeleton({ children = SKELETON_ROWS, ...props }: ConversationSkeletonProps) {
  return <conversation.Skeleton {...props}>{children}</conversation.Skeleton>;
}

export type ConversationLoadingProps = ComponentProps<typeof conversation.Loading>;

/** The visually hidden status read while `status` is `"loading"`: "Loading conversation", unless you pass children. */
export function ConversationLoading({
  children = "Loading conversation",
  ...props
}: ConversationLoadingProps) {
  return <conversation.Loading {...props}>{children}</conversation.Loading>;
}

export type ConversationErrorProps = ComponentProps<typeof conversation.Error>;

/** Shown while `status` is `"error"`: its mark, its words and Retry, unless you pass children. */
export function ConversationError({ children = ERROR_PARTS, ...props }: ConversationErrorProps) {
  return <conversation.Error {...props}>{children}</conversation.Error>;
}

/** The error's status mark. Hidden from assistive technology: the words say it. */
export const ConversationErrorIcon = conversation.ErrorIcon;

export type ConversationErrorTextProps = ComponentProps<typeof conversation.ErrorText>;
const DEFAULT_CONVERSATION_ERROR_TEXT_CHILDREN: ConversationErrorTextProps["children"] = ({ error }) => error;

/** The `error` option's words, unless you pass children. */
export function ConversationErrorText({
  children = DEFAULT_CONVERSATION_ERROR_TEXT_CHILDREN,
  ...props
}: ConversationErrorTextProps) {
  return <conversation.ErrorText {...props}>{children}</conversation.ErrorText>;
}

export type ConversationRetryProps = ComponentProps<typeof conversation.Retry>;

/** Calls `onRetry`, shown only while it's set. "Retry", unless you pass children. */
export function ConversationRetry({ children = "Retry", ...props }: ConversationRetryProps) {
  return <conversation.Retry {...props}>{children}</conversation.Retry>;
}

export type ConversationEarlierProps = ComponentProps<typeof conversation.Earlier>;
const DEFAULT_CONVERSATION_EARLIER_CHILDREN: ConversationEarlierProps["children"] = ({ label }) => label;

/**
 * At the top while `onLoadEarlier` is set: "Loading earlier messages" while it loads, "Beginning of conversation" once
 * `hasEarlier` is `false`, unless you pass children. Always its own height, so its words changing moves nothing.
 */
export function ConversationEarlier({
  children = DEFAULT_CONVERSATION_EARLIER_CHILDREN,
  ...props
}: ConversationEarlierProps) {
  return <conversation.Earlier {...props}>{children}</conversation.Earlier>;
}

export type ConversationNewSinceProps = ComponentProps<typeof conversation.NewSince>;

/** "New since your last visit", unless you pass children. Shown only in the row of the message at `newSince`. */
export function ConversationNewSince({
  children = "New since your last visit",
  ...props
}: ConversationNewSinceProps) {
  return <conversation.NewSince {...props}>{children}</conversation.NewSince>;
}

export type ConversationMarksProps = ComponentProps<typeof conversation.Marks>;
const DEFAULT_CONVERSATION_MARKS_CHILDREN: ConversationMarksProps["children"] = ({
  marks,
  turns,
  minimap,
}) => (
  <>
    {minimap ? <ConversationMinimap /> : null}
    {marks.map((step) => (
      <ConversationMark key={step} value={String(step)} />
    ))}
    {turns.length > 0 ? (
      <conversation.TurnRail>
        {turns.map((index, i) => (
          <conversation.TurnMark key={index} value={String(index)} ordinal={i + 1} />
        ))}
      </conversation.TurnRail>
    ) : null}
  </>
);

/**
 * The track beside the scrollbar that shows each message in `marks`, one `ConversationMark` per 4px step that holds
 * one, unless you pass children. Also renders the keyboard-operable shortcuts from `turnMarks`, and with `minimap`
 * the whole conversation to scale, `ConversationMinimap`.
 */
export function ConversationMarks({
  children = DEFAULT_CONVERSATION_MARKS_CHILDREN,
  ...props
}: ConversationMarksProps) {
  return <conversation.Marks {...props}>{children}</conversation.Marks>;
}

/**
 * One mark on the track, at `--kind-conversation-mark` (0 to 1) down it. `value` is its step. Memoized, so a host
 * render that keeps the marks renders none of them.
 */
export const ConversationMark = memo(conversation.Mark);

/**
 * The minimap `ConversationMarks` draws with `minimap`: the whole conversation to scale and a window where the view is.
 * Memoized, so marks moving on each search keystroke don't render it.
 */
export const ConversationMinimap = memo(conversation.Minimap);

const SKELETON_ROWS = (
  <>
    <span />
    <span />
    <span />
  </>
);

const ERROR_PARTS = (
  <>
    <ConversationErrorIcon />
    <ConversationErrorText />
    <ConversationRetry />
  </>
);
