import {
  type ChatActions,
  type ChatLike,
  type ChatView,
  type ChatViewMessage,
  type ChatViewOptions,
  createChatView,
  type ToolTitles,
  type ToolViews,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import type { ComponentProps, Snippet } from "svelte";
import type { ComposerProps } from "../composer/index.js";
import type { Conversation } from "../conversation/index.js";

export type UIMessage = ChatLike["messages"][number];

export const isRunning = (status: ChatLike["status"]) => status === "submitted" || status === "streaming";

// One view per chat, shared by every component given it, so the conversation shows the message the composer's Stop
// stopped. A chat is known by its `sendMessage`, which `Chat` keeps for its life.
const views = new WeakMap<object, { view: ChatView<never>; options: ChatViewOptions<never> | undefined }>();

/** The chat's shared view. Define `tools` once, outside the component: a new object makes a new view. */
export function viewOf<UI extends UIMessage>(
  chat: ChatLike<UI>,
  options?: ChatViewOptions<UI>,
): ChatView<UI> {
  let entry = views.get(chat.sendMessage);
  const changed =
    options && (entry?.options?.tools !== options.tools || entry?.options?.toolTitles !== options.toolTitles);
  if (!entry || changed) {
    entry = { view: createChatView(options) as ChatView<never>, options: options as ChatViewOptions<never> };
    views.set(chat.sendMessage, entry);
  }
  return entry.view as unknown as ChatView<UI>;
}

/** The chat's handlers, stable for the component's life; they read `current()` when called. */
export function chatActions<UI extends UIMessage>(current: () => ChatLike<UI>): ChatActions {
  const run = () => viewOf(current()).actions(current());
  return {
    submit: (draft) => run().submit(draft),
    stop: () => run().stop(),
    retry: (messageId) => run().retry(messageId),
    approve: (approval, decision) => run().approve(approval, decision),
    deny: (approval, decision) => run().deny(approval, decision),
    alwaysAllow: (approval, decision) => run().alwaysAllow(approval, decision),
  };
}

type ConversationProps = ComponentProps<typeof Conversation>;

// `Omit` would turn the known props into the index signature's `unknown`.
export type ChatConversationProps<UI extends UIMessage = UIMessage> = {
  // Every message renders, so the conversation isn't virtualized.
  [K in keyof ConversationProps as K extends
    | "messageCount"
    | "children"
    | "virtualize"
    | "rowKey"
    | "estimateRowHeight"
    | "onRowsChange"
    ? never
    : K]: ConversationProps[K];
} & {
  /** `new Chat()` from `@ai-sdk/svelte`. */
  chat: ChatLike<UI>;
  /** How each tool shows, by name: its `heading`, or `hidden`. Define it once, outside the component. */
  tools?: ToolViews<UI>;
  /** Titles by tool name, as in 0.9. A tool's `heading` wins. */
  toolTitles?: ToolTitles;
  /** Shown while there are no messages. */
  emptyTitle?: string;
  emptyDescription?: string;
};

export interface ChatMessagePartsProps<UI extends UIMessage = UIMessage> {
  /** A message from the chat view's `read(chat).messages`. */
  message: ChatViewMessage<UI>;
  /** The chat's handlers, which a tool's approval calls. */
  actions: ChatActions;
}

export type ChatComposerProps<UI extends UIMessage = UIMessage> = {
  [K in keyof ComposerProps as K extends "onSubmit" | "onStop" | "running" | "children"
    ? never
    : K]: ComposerProps[K];
} & {
  /** `new Chat()` from `@ai-sdk/svelte`. */
  chat: ChatLike<UI>;
  /** The default prompt's placeholder. */
  placeholder?: string;
  /** Replaces the default attachments, prompt, Attach, Send and Stop. */
  children?: Snippet;
};
