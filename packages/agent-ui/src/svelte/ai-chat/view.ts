import {
  type ApprovalRules,
  type ChatActions,
  type ChatLike,
  type ChatView,
  type ChatViewMessage,
  type ChatViewOptions,
  createChatView,
  type DataRenderers,
  defineToolRenderers as defineRenderers,
  type ToolRenderers,
  type ToolTitles,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import type { ComponentProps, Snippet } from "svelte";
import type { ComposerProps } from "../composer/index.js";
import type { Conversation } from "../conversation/index.js";

export type UIMessage = ChatLike["messages"][number];

/** What a renderer returns: a snippet's, so `output` and `render` are snippets that take the renderer's props. */
export type SnippetNode = ReturnType<Snippet>;

/**
 * Types a renderer for each of the chat's tools, by name: `defineToolRenderers<ChatMessage>()({ read_file: … })`.
 * Each reads its tool's typed input and output, and a name the chat's tools don't have is a type error. `output`
 * and `render` are snippets, like `{#snippet weather({ output })}…{/snippet}`.
 */
export const defineToolRenderers = <UI extends UIMessage>() => defineRenderers<UI, SnippetNode>();

export const isRunning = (status: ChatLike["status"]) => status === "submitted" || status === "streaming";

// One view per chat, shared by every component given it, so the conversation shows the message the composer's Stop
// stopped. A chat is known by its `sendMessage`, which `Chat` keeps for its life.
const views = new WeakMap<object, ChatView<never>>();

/** The chat's shared view, given the newest options. */
export function viewOf<UI extends UIMessage>(
  chat: ChatLike<UI>,
  options?: ChatViewOptions<UI>,
): ChatView<UI> {
  let view = views.get(chat.sendMessage) as ChatView<UI> | undefined;
  if (!view) {
    view = createChatView(options);
    views.set(chat.sendMessage, view as ChatView<never>);
  } else if (options) view.setOptions(options);
  return view;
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
    answer: (toolCallId, output) => run().answer(toolCallId, output),
    answerError: (toolCallId, errorText) => run().answerError(toolCallId, errorText),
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
  /** How each tool shows, by name, from `defineToolRenderers`. A tool without a renderer is a Tool. */
  tools?: ToolRenderers<UI, SnippetNode>;
  /** How each `data-*` part shows, by name without `data-`, as snippets. Data parts without one render nothing. */
  data?: DataRenderers<UI, SnippetNode>;
  /** Titles by tool name, as in 0.9. A tool's `heading` wins. */
  toolTitles?: ToolTitles;
  /** Always allow rules and request expiry, from `createApprovalRules`. A tool offers Always allow with `always`. */
  approvals?: ApprovalRules;
  /** Shown while there are no messages. */
  emptyTitle?: string;
  emptyDescription?: string;
};

export interface ChatMessagePartsProps<UI extends UIMessage = UIMessage> {
  /** A message from the chat view's `read(chat).messages`. */
  message: ChatViewMessage<UI>;
  /** The chat's handlers, which a tool's approval calls. */
  actions: ChatActions;
  /** How each tool shows, by name, from `defineToolRenderers`. A tool without a renderer is a Tool. */
  tools?: ToolRenderers<UI, SnippetNode> | undefined;
  /** How each `data-*` part shows, by name without `data-`, as snippets. Data parts without one render nothing. */
  data?: DataRenderers<UI, SnippetNode> | undefined;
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
