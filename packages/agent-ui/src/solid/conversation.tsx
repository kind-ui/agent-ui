import {
  conversationPrimitive,
  type FollowController,
  followJumpPrimitive,
  followMinimapPrimitive,
} from "@kind-ui/agent-ui/core";
import type { ComponentProps } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, omit, Show } from "solid-js";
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
 * `{(state) => <For each={state.rows} keyed={(row) => row.index}>{(row) => <ConversationRow value={row().key} index={row().index}>…</ConversationRow>}</For>}`.
 */
export const ConversationContent = conversation.Content;
export const ConversationRow = conversation.Row;
const FollowJump = createParts(followJumpPrimitive, { root: "button" }).Root;
export const FollowMinimap = createParts(followMinimapPrimitive, { root: "div" }).Root;

/** Render without children. Pass a controller to use the button outside a Conversation. */
export function ConversationJump(
  props: ComponentProps<typeof conversation.Jump> & { controller?: FollowController },
) {
  const rest = omit(props, "controller");
  return (
    <Show when={props.controller} fallback={<conversation.Jump {...rest} />}>
      {(controller) => (
        <FollowJump {...rest} followController={controller()}>
          {(state) => state.label}
        </FollowJump>
      )}
    </Show>
  );
}
export const ConversationEmpty = conversation.Empty;
export const ConversationEmptyTitle = conversation.EmptyTitle;
export const ConversationEmptyDescription = conversation.EmptyDescription;

export type ConversationSkeletonProps = ComponentProps<typeof conversation.Skeleton>;

/** Three placeholder rows while `status` is `"loading"`, unless you pass children. Hidden from assistive technology. */
export function ConversationSkeleton(props: ConversationSkeletonProps) {
  return (
    <conversation.Skeleton {...omit(props, "children")}>
      {props.children ?? (
        <>
          <span />
          <span />
          <span />
        </>
      )}
    </conversation.Skeleton>
  );
}

export type ConversationLoadingProps = ComponentProps<typeof conversation.Loading>;

/** The visually hidden status read while `status` is `"loading"`: "Loading conversation", unless you pass children. */
export function ConversationLoading(props: ConversationLoadingProps) {
  return (
    <conversation.Loading {...omit(props, "children")}>
      {props.children ?? "Loading conversation"}
    </conversation.Loading>
  );
}

export type ConversationErrorProps = ComponentProps<typeof conversation.Error>;

/** Shown while `status` is `"error"`: its mark, its words and Retry, unless you pass children. */
export function ConversationError(props: ConversationErrorProps) {
  return (
    <conversation.Error {...omit(props, "children")}>
      {props.children ?? (
        <>
          <ConversationErrorIcon />
          <ConversationErrorText />
          <ConversationRetry />
        </>
      )}
    </conversation.Error>
  );
}

/** The error's status mark. Hidden from assistive technology: the words say it. */
export const ConversationErrorIcon = conversation.ErrorIcon;

export type ConversationErrorTextProps = ComponentProps<typeof conversation.ErrorText>;

/** The `error` option's words, unless you pass children. */
export function ConversationErrorText(props: ConversationErrorTextProps) {
  return (
    <conversation.ErrorText {...omit(props, "children")}>
      {props.children ?? ((state) => state.error)}
    </conversation.ErrorText>
  );
}

export type ConversationEarlierProps = ComponentProps<typeof conversation.Earlier>;

/**
 * At the top while `onLoadEarlier` is set: "Loading earlier messages" while it loads, "Beginning of conversation" once
 * `hasEarlier` is `false`, unless you pass children. Always its own height, so its words changing moves nothing.
 */
export function ConversationEarlier(props: ConversationEarlierProps) {
  return (
    <conversation.Earlier {...omit(props, "children")}>
      {props.children ?? ((state) => state.label)}
    </conversation.Earlier>
  );
}

export type ConversationNewSinceProps = ComponentProps<typeof conversation.NewSince>;

/** "New since your last visit", unless you pass children. Shown only in the row of the message at `newSince`. */
export function ConversationNewSince(props: ConversationNewSinceProps) {
  return (
    <conversation.NewSince {...omit(props, "children")}>
      {props.children ?? "New since your last visit"}
    </conversation.NewSince>
  );
}

export type ConversationRetryProps = ComponentProps<typeof conversation.Retry>;

/** Calls `onRetry`, shown only while it's set. "Retry", unless you pass children. */
export function ConversationRetry(props: ConversationRetryProps) {
  return <conversation.Retry {...omit(props, "children")}>{props.children ?? "Retry"}</conversation.Retry>;
}

export type ConversationMarksProps = ComponentProps<typeof conversation.Marks>;

/**
 * The track beside the scrollbar that shows each message in `marks`, one `ConversationMark` per 4px step that holds
 * one, unless you pass children. Also renders the keyboard-operable shortcuts from `turnMarks`, and with `minimap`
 * the whole conversation to scale, `ConversationMinimap`.
 */
export function ConversationMarks(props: ConversationMarksProps) {
  return (
    <conversation.Marks {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <>
            <conversation.Minimap />
            <For each={state.marks}>{(step) => <ConversationMark value={String(step)} />}</For>
            <Show when={state.turns.length > 0}>
              <conversation.TurnRail>
                <For each={state.turns}>
                  {(index, ordinal) => (
                    <conversation.TurnMark value={String(index)} ordinal={ordinal() + 1} />
                  )}
                </For>
              </conversation.TurnRail>
            </Show>
          </>
        ))}
    </conversation.Marks>
  );
}

/** One mark on the track, at `--kind-conversation-mark` (0 to 1) down it. `value` is its step. */
export const ConversationMark = conversation.Mark;

/** The minimap `ConversationMarks` draws with `minimap`: the whole conversation to scale and a window where the view is. */
export const ConversationMinimap = conversation.Minimap;
