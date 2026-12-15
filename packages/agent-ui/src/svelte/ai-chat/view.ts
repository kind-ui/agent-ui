import type { ApprovalModeOption, ContextWindowOption, EffortLevel } from "@kind-ui/agent-ui";
import {
  type ApprovalRules,
  type ChatActions,
  type ChatGroup,
  type ChatLike,
  type ChatSendOptions,
  type ChatSettings,
  type ChatStarters,
  type ChatSteer,
  type ChatView,
  type ChatViewMessage,
  type ChatViewOptions,
  createChatView,
  type DataRenderers,
  type DynamicToolRenderers,
  defineToolRenderers as defineRenderers,
  liveActions,
  type ToolRenderers,
  type ToolTitles,
  type TurnSettings,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import type { ChatBranches } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
import type { ChatConnection } from "@kind-ui/agent-ui/adapters/ai-sdk/connection";
import { harnessTools as harnessRenderers } from "@kind-ui/agent-ui/adapters/ai-sdk/harness";
import type { FeedbackRating } from "@kind-ui/agent-ui/core";
import type { ComponentProps, Snippet } from "svelte";
import type { ComposerProps } from "../composer/index.js";
import type { Conversation } from "../conversation/index.js";
import type { ModelControlModel } from "../model-control/index.js";

export type UIMessage = ChatLike["messages"][number];

/** What a renderer returns: a snippet's, so `output` and `render` are snippets that take the renderer's props. */
export type SnippetNode = ReturnType<Snippet>;

/**
 * Types a renderer for each of the chat's tools, by name: `defineToolRenderers<ChatMessage>()({ read_file: … })`.
 * Each reads its tool's typed input and output, and a name the chat's tools don't have is a type error. `output`
 * and `render` are snippets, like `{#snippet weather({ output })}…{/snippet}`.
 */
export const defineToolRenderers = <UI extends UIMessage>() => defineRenderers<UI, SnippetNode>();

/**
 * Renderers for a coding agent's built-in tools, from the AI SDK's harnesses: spread them onto `ChatConversation`,
 * `{...harnessTools()}`.
 */
export const harnessTools = () => harnessRenderers<SnippetNode>();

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

/** The chat's handlers, stable for the component's life; they read `current()` and `send()` when called. */
export function chatActions<UI extends UIMessage>(
  current: () => ChatLike<UI>,
  send?: () => ChatSendOptions,
): ChatActions {
  return liveActions(() => viewOf(current()).actions(current(), send?.()));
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
  /** How each dynamic tool shows, by name, like a coding agent's `fileChange`: `harnessTools()` sets them. */
  dynamic?: DynamicToolRenderers<SnippetNode>;
  /** How each `data-*` part shows, by name without `data-`, as snippets. Data parts without one render nothing. */
  data?: DataRenderers<UI, SnippetNode>;
  /** Titles by tool name, as in 0.9. A tool's `heading` wins. */
  toolTitles?: ToolTitles;
  /** Always allow rules and request expiry, from `createApprovalRules`. A tool offers Always allow with `always`. */
  approvals?: ApprovalRules;
  /**
   * Folds each assistant turn's work, everything up to its last tool call, into one Step Group whose line names it
   * and how long it took. It folds a second after the turn finishes; the answer after the work stays out, as does
   * thinking while it streams. On unless `false`; an object sets Step Group's `minItems` and `maxClauses`.
   */
  group?: ChatGroup;
  /**
   * Keeps every version edit and regenerate replace, with a "2 of 3" switcher, refused while the chat runs. On by
   * default, unless `tools` or `dynamic` hold `harnessTools()`: a coding agent keeps its own history, which switching
   * can't rewind. `false` turns it off; Edit and Regenerate then replace. To save versions, make
   * `createChatBranches(saved)` once for the chat, outside the markup, and save its `snapshot()`.
   */
  branches?: boolean | ChatBranches<UI>;
  /**
   * Copy on every message once it's settled, beside Edit on a person's and Regenerate on an answer.
   * @default true
   */
  copy?: boolean;
  /** Called when a person rates an answer: adds thumbs up and down to each answer's actions. */
  onFeedback?: (messageId: string, rating: FeedbackRating) => void;
  /** More actions for a message's toolbar, after the defaults, as `KindToolbarButton`s or components that wrap one. */
  messageActions?: Snippet<[ChatViewMessage<UI>]>;
  /** Shown under a message, after its toolbar, like a citation list or a note. */
  messageFooter?: Snippet<[ChatViewMessage<UI>]>;
  /** Shown above the messages, outside the scrolling list, like the chat's title. */
  header?: Snippet;
  /**
   * Follows a resumable or durable stream, from `createChatConnection`, whose `fetch` the chat's transport takes:
   * Connection Status shows while it reconnects and offers Retry once it's offline, and Stop calls its `stop` first.
   */
  connection?: ChatConnection<UI>;
  /**
   * Shown while there are no messages; `false` shows none.
   * @default "How can I help?"
   */
  emptyTitle?: string | false;
  emptyDescription?: string;
  /** Prompts offered while there are no messages: a press sends one. Strings, or `{ label, description, prompt }`. */
  starters?: ChatStarters;
};

export interface ChatMessagePartsProps<UI extends UIMessage = UIMessage> {
  /** A message from the chat view's `read(chat).messages`. */
  message: ChatViewMessage<UI>;
  /** The chat's handlers, which a tool's approval calls. */
  actions: ChatActions;
  /** How each tool shows, by name, from `defineToolRenderers`. A tool without a renderer is a Tool. */
  tools?: ToolRenderers<UI, SnippetNode> | undefined;
  /** How each dynamic tool shows, by name, like a coding agent's `fileChange`. */
  dynamic?: DynamicToolRenderers<SnippetNode> | undefined;
  /** How each `data-*` part shows, by name without `data-`, as snippets. Data parts without one render nothing. */
  data?: DataRenderers<UI, SnippetNode> | undefined;
  /** Folds the turn's work into one Step Group, from the message's `summary`. On unless `false`. */
  group?: ChatGroup | undefined;
}

export type ChatComposerProps<UI extends UIMessage = UIMessage> = {
  [K in keyof ComposerProps as K extends
    | "onSubmit"
    | "onStop"
    | "running"
    | "onSteer"
    | "steerModes"
    | "children"
    | "history"
    | "draftKey"
    ? never
    : K]: ComposerProps[K];
} & {
  /** `new Chat()` from `@ai-sdk/svelte`. */
  chat: ChatLike<UI>;
  /**
   * The chat was made with `experimental_queue: true`: sending while a turn runs queues the message, which shows in
   * a Queue docked in the composer with Send now, Edit and Remove.
   */
  queue?: boolean;
  /** Steers the running turn through your server: adds Steer, and Stop and send. */
  steer?: ChatSteer;
  /** The default prompt's placeholder. */
  placeholder?: string;
  /** Shown above the prompt, beside the defaults, like a Context Bar. A Context Bar without chips takes no room. */
  above?: Snippet;
  /** Shown after Attach, beside the defaults, like a Model Control or an Approval Mode. */
  controls?: Snippet;
  /** What ArrowUp brings back, oldest first. Defaults to what the person sent in this chat; `false` turns it off. */
  history?: readonly string[] | false;
  /**
   * Keeps an unsent draft per chat in `draftStorage`, which defaults to session storage. Defaults to the chat's `id`;
   * `false` keeps none.
   */
  draftKey?: string | false;
  /**
   * The model's context window, in tokens. With it, a Context Meter after Attach shows how full the window is once
   * an answer's `metadata` has its `usage` or `totalUsage`, as the AI SDK's `messageMetadata` sends it.
   */
  contextSize?: number;
  /**
   * What the person chose for the agent, which the Model Control and Approval Mode show and change. Send it from the
   * transport's `prepareSendMessagesRequest` with `settings.forRequest(id, messages)`: a change made while a turn runs
   * applies to the next message, and says so beside them.
   */
  settings?: TurnSettings<ChatSettings>;
  /** With `settings`, a Model Control after Attach offers these models. */
  models?: ModelControlModel[];
  /** The Model Control's effort levels. */
  levels?: EffortLevel[];
  /** The Model Control's context windows. */
  contextWindows?: ContextWindowOption[];
  /** With `settings`, an Approval Mode after the Model Control: `true` offers `APPROVAL_MODES`, or pass your own. */
  approvalMode?: boolean | ApprovalModeOption[];
  /** Replaces the default queue, attachments, prompt, Attach, Send and Stop. */
  children?: Snippet;
};
