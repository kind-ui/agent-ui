"use client";

import type { QueueItem, Source, TokenUsage } from "@kind-ui/agent-ui";
import {
  type ApprovalRules,
  type ChatActions,
  type ChatChanges,
  type ChatChangeTarget,
  type ChatFollowUps,
  type ChatGroup,
  type ChatLike,
  type ChatSendOptions,
  type ChatStarters,
  type ChatSteer,
  type ChatUsage,
  type ChatView,
  type ChatViewMessage,
  type ChatViewOptions,
  type ChatViewPart,
  type ChatViewState,
  type DataRenderers,
  type DynamicToolRenderers,
  defineToolRenderers as defineRenderers,
  type ToolRenderer,
  type ToolRenderers,
  type TurnSettings,
  type TurnSummary,
  turnChanges,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import { branchesOf, type ChatBranches } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
import type { ChatConnection, ChatConnectionState } from "@kind-ui/agent-ui/adapters/ai-sdk/connection";
import { harnessTools as harnessRenderers } from "@kind-ui/agent-ui/adapters/ai-sdk/harness";
import {
  artifactsOf,
  type ChatChangeDecisions,
  chatGroup,
  chatMarkdown,
  chatTurnPreview,
  chatViewFor,
  composerSends,
  createMinimapTurnStart,
  createNewSince,
  createSearchMessages,
  decide,
  EMPTY_TITLE,
  editNote,
  followUpsOf,
  isRunning,
  liveActions,
  messageText,
  rendererFor,
  rowEstimate,
  starterItems,
  starterPrompt,
  streams,
  toolDisplay,
  toolRendererProps,
  usageText,
  withDecisions,
  workParts,
} from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
import {
  type ChatThreadsOptions,
  type ChatThreadsState,
  createChatThreads,
  type ChatThreads as Threads,
} from "@kind-ui/agent-ui/adapters/ai-sdk/threads";
import {
  type AttachmentItem,
  type CheckpointScope,
  type ConversationPosition,
  createConversationController,
  createSpeechSynthesis,
  type DiffTarget,
  downloadText,
  type FeedbackRating,
  type MarkdownExtension,
  type MessageActionsVisibility,
  type ShortcutOption,
  type SpeechOutput,
  searchText,
} from "@kind-ui/agent-ui/core";
import { createSessionStorage } from "@ui-sdk/core";
import {
  type ComponentProps,
  createContext,
  memo,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Attachments } from "./attachments.js";
import { ChangeReview } from "./change-review.js";
import { Checkpoint } from "./checkpoint.js";
import {
  Composer,
  ComposerAttach,
  ComposerAttachments,
  ComposerInput,
  type ComposerProps,
  ComposerSendMenu,
  ComposerStop,
  ComposerSubmit,
} from "./composer.js";
import { ConnectionStatus } from "./connection-status.js";
import { ContextMeter } from "./context-meter.js";
import {
  Conversation,
  ConversationContent,
  ConversationEarlier,
  ConversationEmpty,
  ConversationEmptyDescription,
  ConversationEmptyTitle,
  ConversationError,
  conversationJumpPart as ConversationJump,
  ConversationLoading,
  ConversationMarks,
  ConversationNewSince,
  ConversationRow,
  ConversationSkeleton,
  ConversationViewport,
} from "./conversation.js";
import { ConversationSearch } from "./conversation-search.js";
import { Diff } from "./diff.js";
import { Feedback } from "./feedback.js";
import { KindToolbar, KindToolbarButton } from "./internal/toolbar.js";
import { Markdown, type MarkdownComponents } from "./markdown.js";
import {
  Message,
  MessageBranch,
  MessageBranchLabel,
  MessageBranchNext,
  MessageBranchPrevious,
  MessageContent,
  MessageCopy,
  MessageDelivery,
  MessageEdit,
  MessageEditor,
  MessageMore,
  MessageOutcome,
  MessageReadAloud,
  MessageRegenerate,
  MessageToolbar,
} from "./message.js";
import { Plan } from "./plan.js";
import { Question } from "./question.js";
import { Queue } from "./queue.js";
import { Reasoning } from "./reasoning.js";
import { Sources } from "./sources.js";
import { Status } from "./status.js";
import { StepGroup } from "./step-group.js";
import { Subagent } from "./subagent.js";
import { Suggestion } from "./suggestion.js";
import { Terminal } from "./terminal.js";
import { ThreadList, type ThreadListProps } from "./thread-list.js";
import {
  Tool,
  ToolApproval,
  ToolContent,
  ToolError,
  ToolIcon,
  ToolInput,
  ToolMeta,
  ToolOutput,
  ToolRetry,
  ToolTitle,
  ToolTrigger,
} from "./tool.js";

type UIMessage = ChatLike["messages"][number];

export type {
  ChatGroup,
  ChatStarter,
  ChatStarters,
  DataRendererProps,
  DataRenderers,
  DynamicToolRenderers,
  ToolRenderer,
  ToolRendererProps,
  ToolRenderers,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
export {
  diffTool,
  fileSearchTool,
  planTool,
  questionTool,
  rowTool,
  subagentTool,
  terminalTool,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
export type { ChatBranches, StoredBranches } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
export { createChatBranches } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
export type {
  ChatConnection,
  ChatConnectionOptions,
  ChatConnectionState,
  ChatStopRequest,
} from "@kind-ui/agent-ui/adapters/ai-sdk/connection";
export { createChatConnection } from "@kind-ui/agent-ui/adapters/ai-sdk/connection";
export type { HarnessRenderers } from "@kind-ui/agent-ui/adapters/ai-sdk/harness";
export type {
  ChatStore,
  ChatThread,
  ChatThreadsOptions,
  StoredThread,
} from "@kind-ui/agent-ui/adapters/ai-sdk/threads";

/**
 * Renderers for a coding agent's built-in tools, from the AI SDK's harnesses: spread them onto `ChatConversation`,
 * `{...harnessTools()}`. Call it once, outside the component, so rows keep their renderers.
 */
export const harnessTools = () => harnessRenderers<ReactNode>();

/**
 * Types a renderer for each of the chat's tools, by name: `defineToolRenderers<ChatMessage>()({ read_file: … })`.
 * Each reads its tool's typed input and output, and a name the chat's tools don't have is a type error.
 */
export const defineToolRenderers = <UI extends UIMessage>() => defineRenderers<UI, ReactNode>();

type Renderers = {
  extensions?: MarkdownExtension[] | undefined;
  markdownComponents?: MarkdownComponents | undefined;
  tools?: ToolRenderers<UIMessage, ReactNode> | undefined;
  dynamic?: DynamicToolRenderers<ReactNode> | undefined;
  data?: DataRenderers<UIMessage, ReactNode> | undefined;
};

/** What `useChatView` returns: the chat as the components show it, and its handlers. */
export interface ChatViewResult<UI extends UIMessage = UIMessage> extends ChatViewState<UI> {
  /** Stable for the chat's life, so rows that take them don't render again. */
  actions: ChatActions;
}

// `useChat()` returns a new object on every render; the handlers read the newest one when called, so they stay the
// same for the chat's life.
function useChatActions<UI extends UIMessage>(chat: ChatLike<UI>, send?: ChatSendOptions): ChatActions {
  const latest = useRef(chat);
  const sending = useRef(send);
  useLayoutEffect(() => {
    latest.current = chat;
    sending.current = send;
  });
  const [actions, setActions] = useState(() => chatActions(latest, sending, chat.sendMessage));
  if (actions.key !== chat.sendMessage) setActions(chatActions(latest, sending, chat.sendMessage));
  return actions;
}

function chatActions<UI extends UIMessage>(
  latest: { current: ChatLike<UI> },
  sending: { current: ChatSendOptions | undefined },
  key: unknown,
): ChatActions & { key: unknown } {
  const live: ChatLike<UI> = {
    get id() {
      return latest.current.id;
    },
    get messages() {
      return latest.current.messages;
    },
    get status() {
      return latest.current.status;
    },
    get error() {
      return latest.current.error;
    },
    sendMessage: (message) => latest.current.sendMessage(message),
    regenerate: (options) => latest.current.regenerate(options),
    stop: () => latest.current.stop(),
    resumeStream: () => latest.current.resumeStream?.() ?? Promise.resolve(),
    setMessages: (messages) => latest.current.setMessages?.(messages),
    clearError: () => latest.current.clearError?.(),
    addToolApprovalResponse: (response) => latest.current.addToolApprovalResponse(response),
    get addToolOutput() {
      const chat = latest.current;
      const add = chat.addToolOutput;
      return add && ((output: Parameters<typeof add>[0]) => add.call(chat, output));
    },
    get experimental_queuedMessages() {
      return latest.current.experimental_queuedMessages;
    },
    experimental_removeQueuedMessage: (id) => latest.current.experimental_removeQueuedMessage?.(id),
    experimental_sendQueuedMessageNow: (id) =>
      latest.current.experimental_sendQueuedMessageNow?.(id) ?? Promise.resolve(),
  };
  return { key, ...liveActions(() => chatViewFor(latest.current).actions(live, sending.current)) };
}

// Renders again when the view changes without the chat, as when a steer is sent.
function useViewChanges(view: ChatView<never>) {
  const [, changed] = useReducer((count: number) => count + 1, 0);
  useEffect(() => view.subscribe(changed), [view]);
}

/**
 * Maps `useChat()`'s return for the components, on every render. Every component given the same chat shares one
 * view.
 */
export function useChatView<UI extends UIMessage>(
  chat: ChatLike<UI>,
  options?: ChatViewOptions<UI>,
): ChatViewResult<UI> {
  const actions = useChatActions(chat);
  const view = chatViewFor(chat, options);
  useViewChanges(view as ChatView<never>);
  return { ...view.read(chat), actions };
}

const MARKS = <ConversationMarks />;
const REWIND_SCOPES: CheckpointScope[] = ["conversation"];

// One element for every render, so a chunk renders none of them.
const EARLIER = <ConversationEarlier />;

const STATE_PARTS = (
  <>
    <ConversationSkeleton />
    <ConversationLoading />
    <ConversationError />
  </>
);

export type ChatConversationProps<UI extends UIMessage = UIMessage> = Omit<
  ComponentProps<typeof Conversation>,
  | "messageCount"
  | "children"
  | "virtualize"
  | "rowKey"
  | "estimateRowHeight"
  | "estimateRow"
  | "onRowsChange"
  | "positionKey"
  | "positions"
  | "turnStart"
  | "minimapTurnStart"
  | "newSince"
  | "activity"
> & {
  /** Announces when the assistant starts, finishes, stops, or fails. */
  announceActivity?: boolean;
  /** `useChat()`'s return. */
  chat: ChatLike<UI>;
  /**
   * Renders only the messages in view, each measured as it mounts, so a chat of a thousand messages mounts and
   * scrolls as one of ten does. Rows holding focus, a search's match or the newest message stay rendered. `false`
   * renders every message. Read once, when the conversation mounts.
   * @default true
   */
  virtualize?: boolean;
  /**
   * Find in the chat: `mod+f` opens Conversation Search over every message's text, rendered or not, and marks the
   * messages that match beside the scrollbar. A message is searched once it has settled. `false` leaves `mod+f` to the
   * browser; an object sets the `shortcut` and the `label`.
   * @default true
   */
  search?: boolean | ChatSearch;
  /**
   * Keeps the reader's place per chat, with `virtualize`: switching back to a chat, or mounting it again, returns to
   * where they were, or to the end if they were there. Positions last as long as the tab. `false` always opens at the
   * end.
   * @default chat.id
   */
  positionKey?: string | false;
  /**
   * A message the person sends rises to the top of the view and the answer streams in below it, until it passes the
   * fold and is followed. `false` follows the end from the start, as a log does.
   * @default true
   */
  anchorTurns?: boolean;
  /**
   * When the reader last saw this chat, as a date or the id of the last message they saw: "New since your last visit"
   * shows before the first message after it, by `metadata.createdAt` for a date. `lastSeenId` wins.
   */
  lastSeenAt?: Date | number | string;
  lastSeenId?: string;
  /**
   * Markdown syntax beyond GitHub's for the messages' text, like `math()` from `@kind-ui/agent-ui/markdown/math`;
   * the search reads the messages with them too. Read when each message mounts.
   */
  extensions?: MarkdownExtension[];
  /**
   * What renders links, images, inline code and code blocks in the messages' text, as Markdown's `components`. Keep
   * one object, made outside the component that passes it, so a new message renders no earlier one again.
   */
  markdownComponents?: MarkdownComponents;
  /** How each tool shows, by name, from `defineToolRenderers`. A tool without a renderer is a Tool. */
  tools?: ToolRenderers<UI, ReactNode>;
  /** How each dynamic tool shows, by name, like a coding agent's `fileChange`: `harnessTools()` sets them. */
  dynamic?: DynamicToolRenderers<ReactNode>;
  /** How each `data-*` part shows, by name without `data-`. Data parts without one render nothing. */
  data?: DataRenderers<UI, ReactNode>;
  /** Always allow rules and request expiry, from `createApprovalRules`. A tool offers Always allow with `always`. */
  approvals?: ApprovalRules;
  /**
   * Folds each assistant turn's work, everything up to its last tool call, into one Step Group whose line names it
   * ("Read `auth.ts`, edited 2 files and ran `npm test`") and how long it took. It folds a second after the turn
   * finishes; the answer after the work stays out, as does thinking while it streams. Tools word themselves through
   * their `summary`. On unless `false`; an object sets Step Group's `minItems`, `maxClauses`
   * and `titleStyle` (`"time"` reads a finished turn as "Worked for 2 min", "14 steps").
   */
  group?: ChatGroup;
  /**
   * A checkpoint above each message the person sent: Restore asks first, stops a running turn, then takes the chat
   * back to before that message, through `actions.rewind`, and gives its text back to the composer to edit and send
   * again. With `branches`, what was rewound stays a branch once they do.
   * @default false
   */
  rewind?: boolean;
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
  /**
   * More actions for a message's toolbar, after the defaults, as `KindToolbarButton`s or components that wrap one.
   * Make it once, outside the component or in `useCallback`, so rows don't render again on each chunk.
   */
  messageActions?: (message: ChatViewMessage<UI>) => ReactNode;
  /** Shown under a message, after its toolbar, like a citation list or a note. Make it once, as `messageActions`. */
  messageFooter?: (message: ChatViewMessage<UI>) => ReactNode;
  /**
   * Each answer's tokens and cost under it once it settles, like "12.3K tokens · $0.04", from the `metadata` that
   * `usageMetadata` writes. Off unless `harnessTools()` turns it on.
   */
  usage?: boolean;
  /** Shown above the messages, outside the scrolling list, like the chat's title. */
  header?: ReactNode;
  /**
   * Follows a resumable or durable stream, from `createChatConnection`, whose `fetch` the chat's transport takes:
   * Connection Status shows while it reconnects and offers Retry once it's offline, and Stop calls its `stop` first.
   */
  connection?: ChatConnection<UI>;
  /**
   * Shown while there are no messages; `false` shows none.
   * @default "How can I help?"
   */
  emptyTitle?: ReactNode;
  emptyDescription?: ReactNode;
  /** Prompts offered while there are no messages: a press sends one. Strings, or `{ label, description, prompt }`. */
  starters?: ChatStarters;
  /**
   * Prompts offered under the last answer once it's done, as `starters` are: a function of that answer, or the name
   * of a `data-*` part, without `data-`, whose data holds them. Make a function once, outside the component.
   */
  followUps?: ChatFollowUps<ChatViewMessage<UI>>;
};

/** Conversation Search's keys and name in `ChatConversation`. */
export type ChatSearch = {
  /**
   * Keys that open the search, `false` for none, or a `ShortcutBinding` your app's keymap runs.
   * @default "mod+f"
   */
  shortcut?: ShortcutOption;
  /** @default "Search in conversation" */
  label?: string;
};

// Where each chat's reader was, by chat id, for the tab's life.
const positions = new Map<string, ConversationPosition>();

/** The chat's messages in a Conversation, each a Message whose parts render through `ChatMessageParts`. */
export function ChatConversation<UI extends UIMessage>({
  chat,
  extensions,
  markdownComponents,
  tools,
  dynamic,
  data,
  approvals,
  group,
  branches,
  connection,
  changes = true,
  copy = true,
  actionsVisibility,
  readAloud,
  onFeedback,
  messageActions,
  messageFooter,
  usage = false,
  header,
  emptyTitle = EMPTY_TITLE,
  emptyDescription,
  starters,
  followUps,
  virtualize = true,
  search = true,
  positionKey,
  anchorTurns = true,
  turnPreview,
  rewind = false,
  announceActivity = false,
  turnMarks,
  lastSeenAt,
  lastSeenId,
  controller: hostController,
  ...props
}: ChatConversationProps<UI>) {
  const versions = branchesOf(chat, branches ?? true);
  const view = useChatView(chat, {
    ...(tools !== undefined && { tools }),
    ...(dynamic !== undefined && { dynamic }),
    ...(approvals !== undefined && { approvals }),
    branches: versions,
    connection,
  });
  const { messages, actions } = view;
  const shown = useRef(messages);
  shown.current = messages;
  const extras = useMemo<RowExtras>(
    () => ({
      changes: changes === false ? undefined : changes === true ? NO_CHANGES : (changes as ChatChanges),
      copy,
      actionsVisibility,
      // Read as an edit starts, so a new message doesn't render every earlier row again.
      editNote: (id: string) => editNote(shown.current, id, versions !== undefined),
      speech: readAloud === true ? createSpeechSynthesis() : readAloud || undefined,
      downloadChat: () => downloadText(chatMarkdown(shown.current), "chat.md", "text/markdown"),
      onFeedback,
      messageActions: messageActions as RowExtras["messageActions"],
      messageFooter: messageFooter as RowExtras["messageFooter"],
      usage,
    }),
    [changes, copy, actionsVisibility, versions, readAloud, onFeedback, messageActions, messageFooter, usage],
  );
  const last = messages.at(-1);
  // As the composer's Send: nothing is offered while the turn waits on the person, like for an approval.
  const waiting = chatViewFor(chat).waiting(chat);
  const offered = useMemo(
    () =>
      followUps && !view.running && !waiting && last?.role === "assistant" && last.status === "complete"
        ? followUpsOf(last, followUps)
        : undefined,
    [followUps, view.running, waiting, last],
  );
  // The virtualizer asks for keys and estimates by index; these read the newest messages without changing identity.
  const grouped = group !== false;
  const rowKey = useCallback((index: number) => {
    const message = shown.current[index];
    return message ? (message.branch?.key ?? message.id) : String(index);
  }, []);
  const estimateRow = useCallback((index: number) => rowEstimate(shown.current[index], grouped), [grouped]);
  const turnStart = useCallback((index: number) => shown.current[index]?.role === "user", []);
  const [turnsOf] = useState(createMinimapTurnStart);
  const minimapTurnStart = props.minimap ? turnsOf(messages) : undefined;
  const defaultTurnPreview = useCallback((index: number) => chatTurnPreview(shown.current, index), []);
  const [newSinceOf] = useState(createNewSince);
  const newSince = newSinceOf(messages, { id: lastSeenId, at: lastSeenAt });
  const [ownController] = useState(createConversationController);
  const controller = hostController ?? ownController;
  const [searchMessages] = useState(createSearchMessages);
  const [marks, setMarks] = useState<readonly number[]>([]);
  const option = typeof search === "object" ? (search.shortcut ?? "mod+f") : "mod+f";
  const binding = typeof option === "object" ? option : undefined;
  // A binding written inline is a new object each render; keep it while what it holds stands.
  const shortcut = useMemo<ShortcutOption>(
    () => binding ?? option,
    [binding ? "binding" : option, binding?.keys, binding?.register],
  );
  const label = typeof search === "object" ? search.label : undefined;
  const found = search === false ? undefined : searchMessages(messages);
  // The same element while the search's messages stand, so a streamed chunk renders no part of it.
  const searchBar = useMemo(
    () =>
      found ? (
        <ConversationSearch
          messages={found}
          conversation={controller}
          shortcut={shortcut}
          {...(label !== undefined && { label })}
          onMarksChange={setMarks}
          {...(extensions !== undefined && { extensions })}
        />
      ) : null,
    [found, controller, shortcut, label, extensions],
  );
  const showTitle = emptyTitle !== false && emptyTitle !== "" && emptyTitle !== null;
  // Rows are keyed by their message's versions, so switching keeps the row and its focus; virtualized, by index, so
  // each measurement stays with its row.
  const row = (message: ChatViewMessage<UI>, index: number, key: string | number) => (
    <ChatRow
      key={key}
      message={message}
      index={index}
      followUps={message === last && offered?.length ? offered : undefined}
      actions={actions}
      extensions={extensions}
      markdownComponents={markdownComponents}
      tools={tools as Renderers["tools"]}
      dynamic={dynamic}
      data={data as Renderers["data"]}
      group={group}
      extras={extras}
      since={index === newSince}
      rewindable={rewind && message.role === "user" && message.revisable === true}
    />
  );
  // One element while its inputs stand, so the content rendering again, as a new turn's room below shrinks with
  // each chunk, renders none of it.
  const rest = useMemo(
    () => (
      <>
        {showTitle || emptyDescription !== undefined || starters?.length ? (
          <ConversationEmpty>
            {showTitle ? <ConversationEmptyTitle>{emptyTitle}</ConversationEmptyTitle> : null}
            {emptyDescription !== undefined ? (
              <ConversationEmptyDescription>{emptyDescription}</ConversationEmptyDescription>
            ) : null}
            {starters?.length ? <ChatStartersRow starters={starters} actions={actions} /> : null}
          </ConversationEmpty>
        ) : null}
        {STATE_PARTS}
      </>
    ),
    [showTitle, emptyTitle, emptyDescription, starters, actions],
  );
  return (
    <Conversation
      messageCount={messages.length}
      virtualize={virtualize}
      rowKey={rowKey}
      estimateRow={estimateRow}
      {...(anchorTurns && { turnStart })}
      {...(minimapTurnStart && { minimapTurnStart })}
      turnPreview={turnPreview ?? defaultTurnPreview}
      {...(turnMarks !== undefined && { turnMarks })}
      {...(announceActivity && { activity: { thread: chat.id, status: view.activityStatus } })}
      {...(newSince !== undefined && { newSince })}
      controller={controller}
      {...(searchBar && { marks })}
      {...(positionKey !== false && { positionKey: positionKey ?? chat.id, positions })}
      data-kind-chat=""
      {...props}
    >
      {header !== undefined ? <div data-chat-header="">{header}</div> : null}
      {searchBar}
      <ConversationViewport>
        <RewindCount value={messages.length}>
          <ConversationContent>
            {virtualize ? (
              ({ rows }) => (
                <>
                  {EARLIER}
                  {rows.map(({ index }) => {
                    const message = messages[index];
                    return message ? row(message, index, index) : null;
                  })}
                  {rest}
                </>
              )
            ) : (
              <>
                {EARLIER}
                {messages.map((message, index) => row(message, index, message.branch?.key ?? message.id))}
                {rest}
              </>
            )}
          </ConversationContent>
        </RewindCount>
      </ConversationViewport>
      <ConversationJump />
      {searchBar || turnMarks?.length || props.minimap ? MARKS : null}
      {connection && view.connection ? (
        <ChatConnectionStatus {...view.connection} connection={connection} resume={chat.resumeStream} />
      ) : null}
    </Conversation>
  );
}

/** Prompts a press sends: the starters while the chat is empty, or the follow-ups under the last answer. */
function ChatStartersRow({
  starters,
  actions,
  followUps,
}: {
  starters: ChatStarters;
  actions: ChatActions;
  followUps?: boolean;
}) {
  return (
    <Suggestion
      {...(followUps ? { "data-chat-follow-ups": "" } : { "data-chat-starters": "" })}
      label={followUps ? "Follow-ups" : "Starters"}
      layout="wrap"
      suggestions={starterItems(starters)}
      onPick={(id) => {
        const text = starterPrompt(starters, id);
        if (text) void actions.submit({ text }).catch(() => {});
      }}
    />
  );
}

/** What every row takes beside its message: the defaults it shows and the host's additions. */
type RowExtras = {
  changes: ChatChanges | undefined;
  copy: boolean;
  actionsVisibility: MessageActionsVisibility | undefined;
  editNote: (id: string) => string | undefined;
  speech: SpeechOutput | undefined;
  downloadChat: () => void;
  onFeedback: ((messageId: string, rating: FeedbackRating) => void) | undefined;
  messageActions: ((message: ChatViewMessage) => ReactNode) | undefined;
  messageFooter: ((message: ChatViewMessage) => ReactNode) | undefined;
  usage: boolean;
};

// Its props stay the same while the chat streams, so a chunk doesn't render it.
const ChatConnectionStatus = /* @__PURE__ */ memo(function ChatConnectionStatus({
  state,
  resuming,
  connection,
  resume,
}: ChatConnectionState & { connection: ChatConnection<never>; resume: (() => Promise<void>) | undefined }) {
  // Retry only once the transport has given up: while it reconnects, another try would race it.
  return (
    <ConnectionStatus
      state={state}
      resuming={resuming}
      {...(state === "offline" && {
        onRetry: () => connection.reconnect(resume === undefined ? {} : { resumeStream: resume }),
      })}
    />
  );
});

// The message count, read only by checkpoints, so a new message renders them and not every row.
const RewindCount = createContext(0);

const ChatRewind = /* @__PURE__ */ memo(function ChatRewind({
  id,
  index,
  text,
  actions,
}: {
  id: string;
  index: number;
  text: string | undefined;
  actions: ChatActions;
}) {
  const count = use(RewindCount);
  return (
    <Checkpoint
      data-chat-checkpoint=""
      scopes={REWIND_SCOPES}
      laterMessages={Math.max(0, count - 1 - index)}
      {...(text !== undefined && { restoreText: text })}
      onRestore={() => actions.rewind(id)}
    />
  );
});

// Earlier messages keep their objects, so a streamed chunk renders only the last row while `tools` and `data` keep
// theirs: define them outside the component or in `useMemo`.
const ChatRow = /* @__PURE__ */ memo(function ChatRow({
  message,
  index,
  followUps,
  actions,
  extensions,
  markdownComponents,
  tools,
  dynamic,
  data,
  group,
  extras,
  since,
  rewindable,
}: {
  message: ChatViewMessage;
  index: number;
  followUps: ChatStarters | undefined;
  actions: ChatActions;
  group?: ChatGroup | undefined;
  extras: RowExtras;
  /** Whether the message is the first new since the reader's last visit. */
  since: boolean;
  /** With `rewind`, whether a checkpoint above the message takes the chat back to before it. */
  rewindable: boolean;
} & Renderers) {
  const user = message.role === "user";
  const files = user ? fileItems(message.parts as ChatViewPart[]) : [];
  const markdown = messageText(message);
  const text = markdown === undefined || user ? markdown : searchText(markdown);
  const error = message.error?.message;
  const { delivery, branch } = message;
  const { actionsVisibility, speech } = extras;
  const added = extras.messageActions?.(message);
  const feedback = !user && extras.onFeedback;
  // Actions show once the message settles, so a streamed chunk renders none of them. More always has Download chat.
  const hasTools = !streams(message);
  const spent = extras.usage && !user && !streams(message) ? usageText(message.summary ?? {}) : undefined;
  return (
    <ConversationRow value={message.branch?.key ?? message.id} index={index}>
      {since ? <ConversationNewSince index={index} /> : null}
      {rewindable ? <ChatRewind id={message.id} index={index} text={markdown} actions={actions} /> : null}
      <Message
        aria-label={user ? "Your message" : "Assistant message"}
        messageRole={message.role}
        status={message.status}
        {...(error !== undefined && { error })}
        onRetry={() => actions.retry(message.id)}
        {...(delivery !== undefined && { delivery })}
        {...(delivery === "not-sent" && { onResend: () => actions.resend(message.id) })}
        {...(text !== undefined && { text })}
        {...(markdown && { markdown })}
        onDownloadChat={extras.downloadChat}
        {...(actionsVisibility !== undefined && { actionsVisibility })}
        {...(!user && speech !== undefined && { speech })}
        {...(user && message.revisable && { editNote: () => extras.editNote(message.id) })}
        {...(message.revisable && {
          ...(branch && {
            branchIndex: branch.index,
            branchCount: branch.count,
            branchDisabled: branch.disabled,
          }),
          onBranchChange: (at: number) => void actions.switchBranch(message.id, at),
          ...(user
            ? { onEdit: (text: string) => void actions.edit(message.id, text).catch(() => {}) }
            : { onRegenerate: () => void actions.regenerate(message.id).catch(() => {}) }),
        })}
      >
        {/* A person's files sit above their bubble, so they stay in view while it's edited, and go with the edit. */}
        {user && files.length > 0 ? (
          <Attachments data-chat-files="" aria-label="Files" items={files} />
        ) : null}
        <MessageContent>
          <ChatParts
            parts={message.parts as ChatViewPart[]}
            actions={actions}
            renderers={{ extensions, markdownComponents, tools, dynamic, data }}
            summary={group === false ? undefined : message.summary}
            group={group}
            live={streams(message)}
            files={!user}
            artifacts
          />
        </MessageContent>
        {!user && extras.changes && !streams(message) ? (
          // Keyed by the version, so another version of the answer doesn't take this one's decisions.
          <ChatTurnChanges
            key={message.id}
            message={message}
            renderers={{ tools, dynamic }}
            changes={extras.changes}
          />
        ) : null}
        {user && message.revisable ? <MessageEditor /> : null}
        {spent ? <p data-chat-usage="">{spent}</p> : null}
        {hasTools ? (
          <MessageToolbar>
            {message.revisable ? BRANCH : null}
            <KindToolbar aria-label="Message actions">
              {extras.copy ? COPY : null}
              {!user && extras.speech ? READ_ALOUD : null}
              {message.revisable ? (user ? EDIT : REGENERATE) : null}
              {MORE}
              {added}
            </KindToolbar>
            {feedback ? (
              <Feedback label="Rate this answer" onRatingChange={(rating) => feedback(message.id, rating)} />
            ) : null}
          </MessageToolbar>
        ) : null}
        {extras.messageFooter?.(message)}
        <MessageDelivery />
        <MessageOutcome />
      </Message>
      {followUps ? <ChatStartersRow starters={followUps} actions={actions} followUps /> : null}
    </ConversationRow>
  );
});

const NO_CHANGES: ChatChanges = {};

/** The files a finished turn changed, folded under it: "3 files changed +12 −3" with Review. */
function ChatTurnChanges({
  message,
  renderers,
  changes,
}: {
  message: ChatViewMessage;
  renderers: Pick<Renderers, "tools" | "dynamic">;
  changes: ChatChanges;
}) {
  const [decided, setDecided] = useState<ChatChangeDecisions>({});
  const { tools, dynamic } = renderers;
  const turn = useMemo(
    () => changes.files?.(message) ?? turnChanges(message, { tools, dynamic }),
    [changes, message, tools, dynamic],
  );
  const files = useMemo(() => withDecisions(turn, decided), [turn, decided]);
  if (files.length === 0) return null;
  // The row keeps a decision once your call resolves, so Diff shows Kept or Undone without new files from you.
  const run =
    (handler: NonNullable<ChatChanges["onKeep"]>, decision: "kept" | "undone") =>
    async (target: DiffTarget) => {
      await handler(target as ChatChangeTarget, message);
      setDecided((current) => decide(current, turn, target, decision));
    };
  const { onKeep, onUndo, onReview } = changes;
  return (
    <ChangeReview
      data-chat-changes=""
      collapsible
      files={files}
      {...(onKeep !== undefined && { onKeep: run(onKeep, "kept") })}
      {...(onUndo !== undefined && { onUndo: run(onUndo, "undone") })}
      {...(onReview && {
        expanded: false,
        onExpandedChange: (expanded: boolean) => {
          if (expanded) onReview(files, message);
        },
      })}
    />
  );
}

// One element each, so a chunk renders none of them.
const BRANCH = (
  <MessageBranch>
    <MessageBranchPrevious />
    <MessageBranchLabel />
    <MessageBranchNext />
  </MessageBranch>
);
const COPY = (
  <MessageCopy>
    <KindToolbarButton aria-label="Copy" />
  </MessageCopy>
);
const EDIT = (
  <MessageEdit>
    <KindToolbarButton aria-label="Edit" />
  </MessageEdit>
);
const READ_ALOUD = <MessageReadAloud />;
const MORE = (
  <MessageMore>
    <KindToolbarButton aria-label="More actions" />
  </MessageMore>
);
const REGENERATE = (
  <MessageRegenerate>
    <KindToolbarButton aria-label="Regenerate" />
  </MessageRegenerate>
);

export interface ChatMessagePartsProps<UI extends UIMessage = UIMessage> {
  /** A message from `useChatView(chat).messages`. */
  message: ChatViewMessage<UI>;
  /** `useChatView(chat).actions`, which a tool's approval calls. */
  actions: ChatActions;
  /** Markdown syntax beyond GitHub's for the text, like `math()` from `@kind-ui/agent-ui/markdown/math`. */
  extensions?: MarkdownExtension[] | undefined;
  /** What renders links, images, inline code and code blocks in the text, as Markdown's `components`. */
  markdownComponents?: MarkdownComponents | undefined;
  /** How each tool shows, by name, from `defineToolRenderers`. A tool without a renderer is a Tool. */
  tools?: ToolRenderers<UI, ReactNode> | undefined;
  /** How each dynamic tool shows, by name, like a coding agent's `fileChange`. */
  dynamic?: DynamicToolRenderers<ReactNode> | undefined;
  /** How each `data-*` part shows, by name without `data-`. Data parts without one render nothing. */
  data?: DataRenderers<UI, ReactNode> | undefined;
  /** Folds the turn's work into one Step Group, from the message's `summary`. On unless `false`. */
  group?: ChatGroup | undefined;
}

/**
 * One message's parts: text as Markdown, reasoning as Reasoning, each tool call through its renderer or as a Tool,
 * its files as Attachments before them and its sources as one Sources after them. Data parts render through `data`.
 */
export function ChatMessageParts<UI extends UIMessage>({
  message,
  actions,
  extensions,
  markdownComponents,
  tools,
  dynamic,
  data,
  group,
}: ChatMessagePartsProps<UI>) {
  const renderers = { extensions, markdownComponents, tools, dynamic, data } as Renderers;
  return (
    <ChatParts
      parts={message.parts as ChatViewPart[]}
      actions={actions}
      renderers={renderers}
      summary={group === false ? undefined : message.summary}
      group={group}
      live={streams(message)}
      artifacts
    />
  );
}

const fileItems = (parts: ChatViewPart[]): AttachmentItem[] =>
  parts.flatMap((part) =>
    part.type === "file" ? [{ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url }] : [],
  );

function ChatParts({
  parts,
  actions,
  renderers,
  summary,
  group,
  live,
  files: withFiles = true,
  artifacts,
}: {
  parts: ChatViewPart[];
  actions: ChatActions;
  renderers: Renderers;
  summary?: TurnSummary | undefined;
  group?: ChatGroup | undefined;
  live?: boolean;
  files?: boolean;
  artifacts?: boolean;
}) {
  const files = withFiles ? fileItems(parts) : [];
  const sources = parts.flatMap((part) => (part.type === "source" ? [part.source] : []));
  const { work, after } = summary ? workParts(parts, live) : { work: [], after: parts };
  const shown = (each: ChatViewPart[]) =>
    each.map((part) => <ChatPart key={part.id} part={part} actions={actions} renderers={renderers} />);
  return (
    <>
      {files.length > 0 ? <Attachments aria-label="Files" items={files} /> : null}
      {summary && work.length > 0 ? (
        <StepGroup
          status={summary.status}
          items={summary.items}
          {...(summary.kinds !== undefined && { kinds: summary.kinds })}
          {...(summary.durationSeconds !== undefined && { durationSeconds: summary.durationSeconds })}
          {...chatGroup(group)}
        >
          {shown(work)}
        </StepGroup>
      ) : null}
      {shown(after)}
      {artifacts
        ? artifactsOf(parts, renderers).map(({ step, renderer }) => (
            <div key={`${step.call.toolCallId}-artifact`} data-chat-artifact="">
              {renderer.artifact?.(toolRendererProps(step, actions))}
            </div>
          ))
        : null}
      {sources.length > 0 ? <Sources sources={sources} /> : null}
    </>
  );
}

function markdownOptions({ extensions, markdownComponents: components }: Renderers) {
  return {
    ...(extensions !== undefined && { extensions }),
    ...(components !== undefined && { components }),
  };
}

function ChatPart({
  part,
  actions,
  renderers,
}: {
  part: ChatViewPart;
  actions: ChatActions;
  renderers: Renderers;
}) {
  if (part.type === "text")
    return (
      <Markdown
        data-message-text=""
        source={part.text}
        streaming={part.state === "streaming"}
        {...markdownOptions(renderers)}
      />
    );
  if (part.type === "reasoning") {
    return (
      <Reasoning
        status={part.state === "streaming" ? "running" : "complete"}
        text={part.text}
        {...markdownOptions(renderers)}
      />
    );
  }
  if (part.type === "data") {
    const render =
      renderers.data && Object.hasOwn(renderers.data, part.name) ? renderers.data[part.name] : undefined;
    return render?.({ id: part.id, data: part.data }) ?? null;
  }
  if (part.type === "step" && part.step.kind === "tool") {
    return <ChatTool step={part.step} actions={actions} renderers={renderers} />;
  }
  return null;
}

type ToolStep = Extract<Extract<ChatViewPart, { type: "step" }>["step"], { kind: "tool" }>;

function ChatTool({
  step,
  actions,
  renderers,
}: {
  step: ToolStep;
  actions: ChatActions;
  renderers: Renderers;
}) {
  const renderer: ToolRenderer<UIMessage, string, ReactNode> | undefined = rendererFor(renderers, step.call);
  const { call, error, alwaysScope: scope } = step;
  const approval = call.approval;
  const { risk, riskText } = renderer ?? {};
  const decide = {
    onApprove: (decision: { reason?: string }) => approval && actions.approve(approval, decision),
    onDeny: (decision: { reason?: string }) => approval && actions.deny(approval, decision),
    ...(scope && {
      onAlwaysAllow: (decision: { reason?: string }) => approval && actions.alwaysAllow(approval, decision),
    }),
    alwaysTarget: call.name,
    ...(scope !== undefined && { alwaysScope: scope }),
    ...(risk !== undefined && { risk }),
    ...(riskText !== undefined && { riskText }),
  };
  const retry = renderer?.retry;
  const onRetry = retry && (() => retry(toolRendererProps(step, actions)));
  const shown = toolDisplay(renderer, step, actions);
  switch (shown.kind) {
    case "render":
      return renderer?.render?.(toolRendererProps(step, actions));
    case "terminal": {
      const { resizable, exitCode, outputHeight, onOutputHeightChange, ...terminal } = shown.terminal;
      return (
        <Terminal
          {...terminal}
          {...(resizable !== undefined && { resizable })}
          {...(exitCode !== undefined && { exitCode })}
          {...(outputHeight !== undefined && { outputHeight })}
          {...(onOutputHeightChange !== undefined && { onOutputHeightChange })}
          {...(approval !== undefined && { approval })}
          {...decide}
        />
      );
    }
    case "plan": {
      const { items, label } = shown.plan;
      return <Plan items={items} {...(label !== undefined && { label })} />;
    }
    case "subagent": {
      const { label, agentName, status, result } = shown.subagent;
      return (
        <Subagent
          status={status}
          {...(label !== undefined && { label })}
          {...(agentName !== undefined && { agentName })}
          {...(result !== undefined && { result })}
        >
          {shown.parts.length > 0 ? (
            <ChatParts parts={shown.parts} actions={actions} renderers={renderers} />
          ) : null}
        </Subagent>
      );
    }
    case "question":
      return <Question {...shown.question} />;
    case "row":
      return (
        <Tool call={call} {...(error !== undefined && { error })}>
          <ToolTrigger>
            <ToolIcon />
            <ToolTitle />
            <ToolMeta />
          </ToolTrigger>
          {shown.detail ? (
            <ToolContent>
              <Markdown source={shown.detail} {...markdownOptions(renderers)} />
            </ToolContent>
          ) : null}
        </Tool>
      );
  }
  const toolProps = {
    ...(error !== undefined && { error }),
    ...(onRetry !== undefined && { onRetry }),
    ...decide,
  };
  if (!shown.files && !shown.output) {
    return <Tool call={shown.call ?? call} {...toolProps} />;
  }
  return (
    <Tool call={call} {...toolProps}>
      <ToolTrigger>
        <ToolIcon />
        <ToolTitle />
        <ToolMeta />
      </ToolTrigger>
      <ToolContent>
        {shown.files ? <Diff files={shown.files} /> : <ToolInput />}
        {renderer?.output && call.output !== undefined ? (
          <ToolOutput>{renderer.output(toolRendererProps(step, actions))}</ToolOutput>
        ) : shown.files ? null : (
          <ToolOutput />
        )}
        <ToolError />
        <ToolRetry />
      </ToolContent>
      <ToolApproval />
    </Tool>
  );
}

export type ChatComposerProps<UI extends UIMessage = UIMessage> = Omit<
  ComposerProps,
  "onSubmit" | "onStop" | "running" | "onSteer" | "steerModes" | "history" | "draftKey"
> & {
  /** `useChat()`'s return. */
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
  above?: ReactNode;
  /** Shown after Attach, beside the defaults, like a Model Control or an Approval Mode. */
  controls?: ReactNode;
  /** What ArrowUp brings back, oldest first. Defaults to what the person sent in this chat; `false` turns it off. */
  history?: readonly string[] | false;
  /**
   * Keeps an unsent draft per chat in `draftStorage`, which defaults to session storage. Defaults to the chat's `id`;
   * `false` keeps none.
   */
  draftKey?: string | false;
  /**
   * The model's context window, in tokens: pass the one your model control has chosen. With it, a Context Meter after
   * Attach shows how full the window is once an answer's `metadata` has its usage, as `usageMetadata` writes it, and
   * lists the chat's tokens and cost in its details.
   */
  contextSize?: number;
  /**
   * The settings your controls change, from `createTurnSettings`. While the chat's turn runs, or waits on the person,
   * with settings other than the ones chosen since, "Applies to your next message" shows beside Send.
   */
  settings?: Pick<TurnSettings<unknown>, "pending" | "subscribe">;
};

// Every chat's draft, by its id, while the tab is open.
const drafts = createSessionStorage("kind-chat-drafts");

/**
 * A Composer that sends to the chat and stops it, with the queue, attachments, a prompt, Attach, Send and Stop.
 * `above` and `controls` add to those; `children` replace them, as Composer's do. ArrowUp brings back what the person
 * sent, an unsent draft is kept per chat, and the prompt takes focus as a chat opens and a paste made outside any
 * field. Children made in the component that calls `useChat()` render again on
 * every chunk, so make them in a component of their own.
 */
export function ChatComposer<UI extends UIMessage>({
  chat,
  queue,
  steer,
  history,
  draftKey,
  contextSize,
  settings,
  ...props
}: ChatComposerProps<UI>) {
  const actions = useChatActions(chat, { queue, steer });
  const view = chatViewFor(chat);
  // Read again when the person changes a setting, as well as on each render the chat causes.
  const subscribe = useCallback(
    (changed: () => void) => settings?.subscribe(changed) ?? (() => {}),
    [settings],
  );
  const pending = useSyncExternalStore(
    subscribe,
    () => settings?.pending(chat) ?? false,
    () => false,
  );
  return (
    <ChatComposerForm
      running={isRunning(chat.status)}
      waiting={view.waiting(chat)}
      queued={view.queued(chat)}
      {...(queue !== undefined && { queue })}
      steering={steer !== undefined}
      actions={actions}
      history={history === false ? undefined : (history ?? view.history(chat))}
      draftKey={draftKey === false ? undefined : (draftKey ?? chat.id)}
      draftStorage={drafts}
      usage={contextSize ? view.usage(chat) : undefined}
      {...(contextSize !== undefined && { contextSize })}
      pending={pending}
      {...props}
    />
  );
}

// Kept from rendering again while the chat streams: only `running`, `waiting`, the queue, the history and the usage
// change it, unless the host passes elements it makes on every render.
const ChatComposerForm = /* @__PURE__ */ memo(function ChatComposerForm({
  running,
  waiting,
  queued,
  queue,
  steering,
  actions,
  placeholder,
  above,
  controls,
  usage,
  contextSize,
  pending,
  children,
  history,
  draftKey,
  ...props
}: Omit<ChatComposerProps, "chat" | "steer" | "history" | "draftKey" | "settings"> & {
  running: boolean;
  waiting: boolean;
  queued: QueueItem[];
  steering: boolean;
  actions: ChatActions;
  history: readonly string[] | undefined;
  draftKey: string | undefined;
  usage: ChatUsage | undefined;
  pending: boolean;
}) {
  // While the turn waits on the person, Send queues, or without a queue nothing sends until they answer; the prompt
  // keeps its focus and draft.
  return (
    <Composer
      running={running || waiting}
      onSubmit={actions.submit}
      {...(!waiting && { onStop: actions.stop })}
      {...composerSends(actions, { queue, steer: steering, waiting })}
      focusOnOpen
      focusOnPaste
      data-kind-chat=""
      {...(history !== undefined && { history })}
      {...(draftKey !== undefined && { draftKey })}
      {...props}
    >
      {children ?? (
        <>
          {queue ? (
            <Queue
              label="Queued messages"
              items={queued}
              onSend={actions.sendQueuedNow}
              onEdit={actions.editQueued}
              onRemove={actions.removeQueued}
            />
          ) : null}
          {above}
          <ComposerAttachments />
          <ComposerInput aria-label="Prompt" {...(placeholder !== undefined && { placeholder })} />
          <div data-chat-composer-controls="">
            <ComposerAttach />
            {controls}
            {usage && contextSize ? (
              <ContextMeter
                used={(usage.context.input ?? 0) + (usage.context.output ?? 0)}
                total={contextSize}
                usage={usage.thread}
                {...(usage.cost !== undefined && { cost: usage.cost })}
                currency={usage.currency}
              />
            ) : null}
          </div>
          {pending ? (
            <Status status="pending" label="Applies to your next message" data-chat-settings-note="" />
          ) : null}
          <ComposerSubmit />
          <ComposerStop />
          <ComposerSendMenu />
        </>
      )}
    </Composer>
  );
});

// What `useChat` listens to on an `@ai-sdk/react` `Chat`; `subscribe` on any other.
type Watchable = {
  "~registerStatusCallback"?: (changed: () => void) => () => void;
  "~registerMessagesCallback"?: (changed: () => void, throttle?: number) => () => void;
  "~registerErrorCallback"?: (changed: () => void) => () => void;
  subscribe?: (changed: () => void) => () => void;
};

function watchChat(chat: object, changed: () => void) {
  const { subscribe, ...callbacks } = chat as Watchable;
  if (subscribe) return subscribe.call(chat, changed);
  const stops = [
    callbacks["~registerStatusCallback"]?.(changed),
    callbacks["~registerMessagesCallback"]?.(changed, 100),
    callbacks["~registerErrorCallback"]?.(changed),
  ];
  return () => {
    for (const stop of stops) stop?.();
  };
}

/** What `useChatThreads` returns: the threads now, and what to do with them. */
export type ChatThreadsResult<Chat> = ChatThreadsState<Chat> &
  Omit<Threads<Chat>, "get" | "subscribe" | "destroy">;

/**
 * Threads over your chat store, a chat per thread you open, so a run keeps going when the person switches. Pass its
 * `chat` to `useChat({ chat })`, and the result to `ChatThreads`. `chat` makes an `@ai-sdk/react` `Chat`. The options
 * are read once, on the first render: a store or factory made later isn't used.
 */
export function useChatThreads<UI extends UIMessage, Chat extends ChatLike<UI>>(
  options: ChatThreadsOptions<UI, Chat>,
): ChatThreadsResult<Chat> {
  // Made once: its chats outlive the component, as runs do.
  const [threads] = useState(() => createChatThreads<UI, Chat>(options, watchChat));
  const state = useSyncExternalStore(threads.subscribe, threads.get, threads.get);
  // Kept while the threads are, so `ChatThreads` doesn't render again on each chunk of the open chat.
  return useMemo(() => {
    const { open, create, rename, remove, search, refresh } = threads;
    return { ...state, open, create, rename, remove, search, refresh };
  }, [threads, state]);
}

export type ChatThreadsProps = Omit<
  ThreadListProps,
  "threads" | "value" | "status" | "onSelect" | "onNew" | "onRename" | "onDelete" | "onLoadMore" | "hasMore"
> & {
  /** `useChatThreads()`'s return. */
  threads: ChatThreadsResult<unknown>;
};

/**
 * A Thread List over `useChatThreads`: each row's run, New chat, and Rename and Delete when your store has them. It
 * renders again only when the threads change, not on each chunk of the open chat.
 */
export const ChatThreads = /* @__PURE__ */ memo(function ChatThreads({
  threads,
  ...props
}: ChatThreadsProps) {
  const { open, create, rename, remove, refresh } = threads;
  const handlers = useMemo(
    () => ({
      onSelect: (id: string) => void open(id),
      onNew: () => create(),
      ...(rename && { onRename: (id: string, { title }: { title: string }) => rename(id, title) }),
      ...(remove && { onDelete: (id: string) => remove(id) }),
      onLoadMore: ({ reason }: { reason: string }) => {
        if (reason === "retry-press") void refresh();
      },
    }),
    [open, create, rename, remove, refresh],
  );
  return (
    <ThreadList
      threads={threads.threads}
      value={threads.value}
      status={threads.status}
      {...handlers}
      {...props}
    />
  );
});
