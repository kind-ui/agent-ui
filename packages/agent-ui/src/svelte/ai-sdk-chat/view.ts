import {
  type ApprovalRules,
  type ChatActions,
  type ChatChanges,
  type ChatFollowUps,
  type ChatGroup,
  type ChatLike,
  type ChatSendOptions,
  type ChatStarters,
  type ChatSteer,
  type ChatViewMessage,
  type ChatViewPart,
  type DataRenderers,
  type DynamicToolRenderers,
  defineToolRenderers as defineRenderers,
  type ToolRenderers,
  type TurnSettings,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import type { ChatBranches } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
import type { ChatConnection } from "@kind-ui/agent-ui/adapters/ai-sdk/connection";
import { harnessTools as harnessRenderers } from "@kind-ui/agent-ui/adapters/ai-sdk/harness";
import { chatViewFor, liveActions } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
import type {
  AttachmentItem,
  FeedbackRating,
  MessageActionsVisibility,
  SpeechOutput,
} from "@kind-ui/agent-ui/core";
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

/**
 * Renderers for a coding agent's built-in tools, from the AI SDK's harnesses: spread them onto `ChatConversation`,
 * `{...harnessTools()}`.
 */
export const harnessTools = () => harnessRenderers<SnippetNode>();

/** The chat's handlers, stable for the component's life; they read `current()` and `send()` when called. */
export function chatActions<UI extends UIMessage>(
  current: () => ChatLike<UI>,
  send?: () => ChatSendOptions,
): ChatActions {
  return liveActions(() => chatViewFor(current()).actions(current(), send?.()));
}

export const fileItems = (parts: ChatViewPart[]): AttachmentItem[] =>
  parts.flatMap((part) =>
    part.type === "file" ? [{ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url }] : [],
  );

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
   * default; `harnessTools()` turns it off, since a coding agent keeps its own history, which switching can't rewind.
   * `false` turns it off; Edit and Regenerate then replace. To save versions, make `createChatBranches(saved)` once
   * for the chat, outside the markup, and save its `snapshot()`.
   */
  branches?: boolean | ChatBranches<UI>;
  /**
   * Under each answer that changed files, once it has finished: "3 files changed +12 −3" with Review, which opens a
   * Change Review of them under it. Its files are `turnChanges`', from the calls `tools` and `dynamic` show as a Diff.
   * On unless `false`; an object passes your own `files`, `onKeep` and `onUndo` to keep or undo them, and `onReview`
   * to open the review in your own panel.
   */
  changes?: boolean | ChatChanges<UI>;
  /**
   * Copy on every message once it's settled, beside Edit on a person's and Regenerate on an answer. Copy writes the
   * plain text; the More menu beside it copies or downloads the Markdown, or downloads the whole chat.
   * @default true
   */
  copy?: boolean;
  /**
   * When each message's actions show on a pointer that hovers: `"last"` on the last message and on the others while
   * hovered or focused, `"hover"` only while hovered or focused, `"always"` always. Touch screens always show them.
   * @default "last"
   */
  actionsVisibility?: MessageActionsVisibility;
  /**
   * Read aloud on each answer: `true` reads with the browser's voices (`createSpeechSynthesis()`), or pass your own
   * `SpeechOutput`, like one that streams from a text to speech API.
   */
  readAloud?: boolean | SpeechOutput;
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
  /**
   * Prompts offered under the last answer once it's done, as `starters` are: a function of that answer, or the name
   * of a `data-*` part, without `data-`, whose data holds them. Make a function once, outside the component.
   */
  followUps?: ChatFollowUps<ChatViewMessage<UI>>;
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
   * The settings your controls change, from `createTurnSettings`. While the chat's turn runs, or waits on the person,
   * with settings other than the ones chosen since, "Applies to your next message" shows beside Send.
   */
  settings?: Pick<TurnSettings<unknown>, "pending" | "subscribe">;
  /** Replaces the default queue, attachments, prompt, Attach, Send and Stop. */
  children?: Snippet;
};
