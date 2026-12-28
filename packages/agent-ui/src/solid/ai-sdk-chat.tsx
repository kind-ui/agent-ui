import type { QueueItem, Source } from "@kind-ui/agent-ui";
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
import type { ChatConnection } from "@kind-ui/agent-ui/adapters/ai-sdk/connection";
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
import type { ComponentProps, JSX } from "@solidjs/web";
import { createSessionStorage } from "@ui-sdk/core";
import { AbstractChat, type ChatInit, type ChatState, type ChatStatus, type UIMessage } from "ai";
import {
  type Accessor,
  createEffect,
  createMemo,
  createRoot,
  createSignal,
  For,
  getOwner,
  Match,
  type Owner,
  omit,
  onCleanup,
  runWithOwner,
  Show,
  Switch,
  snapshot,
  untrack,
} from "solid-js";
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
  ConversationJump,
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
 * `{...harnessTools()}`.
 */
export const harnessTools = () => harnessRenderers<JSX.Element>();

/**
 * Types a renderer for each of the chat's tools, by name: `defineToolRenderers<ChatMessage>()({ read_file: … })`.
 * Each reads its tool's typed input and output, and a name the chat's tools don't have is a type error.
 */
export const defineToolRenderers = <UI extends UIMessage>() => defineRenderers<UI, JSX.Element>();

type Renderers = {
  extensions?: MarkdownExtension[] | undefined;
  markdownComponents?: MarkdownComponents | undefined;
  tools?: ToolRenderers<UIMessage, JSX.Element> | undefined;
  dynamic?: DynamicToolRenderers<JSX.Element> | undefined;
  data?: DataRenderers<UIMessage, JSX.Element> | undefined;
};

// A store's messages are proxies, which `structuredClone` refuses, so each is unwrapped first. `snapshot` leaves a plain
// object as it is, and an edit sends a new message holding the stored message's file parts, so it unwraps at any depth.
const unwrap = (thing: unknown): unknown =>
  Array.isArray(thing)
    ? thing.map(unwrap)
    : thing !== null && typeof thing === "object" && Object.getPrototypeOf(thing) === Object.prototype
      ? Object.fromEntries(Object.entries(snapshot(thing)).map(([key, value]) => [key, unwrap(value)]))
      : thing;
const clone = <T,>(thing: T): T => structuredClone(unwrap(thing)) as T;

class SolidChat<UI extends UIMessage> extends AbstractChat<UI> {
  constructor({ messages = [], ...init }: ChatInit<UI>) {
    // Solid shows a write to a signal only after its flush, and the chat reads back what it just wrote, so the values
    // live in plain variables and the signals only tell readers they changed.
    const changed = { equals: false } as const;
    const [trackMessages, messagesChanged] = createSignal(undefined, changed);
    const [trackStatus, statusChanged] = createSignal(undefined, changed);
    const [trackError, errorChanged] = createSignal(undefined, changed);
    const [trackQueued, queuedChanged] = createSignal(undefined, changed);
    let list = messages;
    let queued: UI[] = [];
    let status: ChatStatus = "ready";
    let error: Error | undefined;
    // Each write keeps every other message's object, so the view maps only the one that changed.
    const state: ChatState<UI> = {
      get status() {
        trackStatus();
        return status;
      },
      set status(next) {
        status = next;
        statusChanged(undefined);
      },
      get error() {
        trackError();
        return error;
      },
      set error(next) {
        error = next;
        errorChanged(undefined);
      },
      get messages() {
        trackMessages();
        return list;
      },
      set messages(next) {
        list = next;
        messagesChanged(undefined);
      },
      get experimental_queuedMessages() {
        trackQueued();
        return queued;
      },
      set experimental_queuedMessages(next) {
        queued = next;
        queuedChanged(undefined);
      },
      pushMessage(message) {
        state.messages = [...list, clone(message)];
      },
      popMessage() {
        state.messages = list.slice(0, -1);
      },
      replaceMessage(index, message) {
        state.messages = list.map((current, at) => (at === index ? clone(message) : current));
      },
      snapshot: clone,
    };
    super({ ...init, state });
  }
}

/**
 * Makes an AI SDK chat whose `messages`, `status`, `error` and `experimental_queuedMessages` are reactive: read them in
 * a memo or JSX and they update. Takes `ChatInit`; without a `transport` it posts to `/api/chat`.
 */
export function createChat<UI extends UIMessage = UIMessage>(init: ChatInit<UI> = {}): AbstractChat<UI> {
  return new SolidChat(init);
}

/** What `useChatView` returns: the chat as the components show it, read reactively, and its handlers. */
export interface ChatViewResult<UI extends UIMessage = UIMessage> extends Readonly<ChatViewState<UI>> {
  /** Stable for the chat's life; each reads the chat when called. */
  actions: ChatActions;
}

/**
 * Maps a reactive chat (`createChat`'s) for the components. Its fields are getters, so read them in JSX or a memo.
 * Every component given the same chat shares one view.
 */
export function useChatView<UI extends UIMessage>(
  chat: ChatLike<UI> | Accessor<ChatLike<UI>>,
  options?: ChatViewOptions<UI> | Accessor<ChatViewOptions<UI> | undefined>,
): ChatViewResult<UI> {
  return chatView(typeof chat === "function" ? chat : () => chat, options, () => undefined);
}

function chatView<UI extends UIMessage>(
  current: Accessor<ChatLike<UI>>,
  options: ChatViewOptions<UI> | Accessor<ChatViewOptions<UI> | undefined> | undefined,
  sending: Accessor<ChatSendOptions | undefined>,
): ChatViewResult<UI> & { followed: Accessor<ChatLike<UI>> } {
  const settings = typeof options === "function" ? options : () => options;
  // The view changes without the chat when a steer is sent.
  const [changes, changed] = createSignal(undefined, { equals: false });
  createEffect(
    () => chatViewFor(current()),
    (view) => view.subscribe(() => changed(undefined)),
  );
  // A chat that isn't reactive but has `subscribe`, as an ACP chat, is followed through it.
  const [chatChanges, chatChanged] = createSignal(undefined, { equals: false });
  createEffect(current, (chat) =>
    typeof (chat as { subscribe?: unknown }).subscribe === "function"
      ? (chat as ChatLike<UI> & { subscribe(listener: () => void): () => void }).subscribe(() =>
          chatChanged(undefined),
        )
      : undefined,
  );
  const followed = () => {
    chatChanges();
    return current();
  };
  // Lazy, so a component that reads only `status` or `running` (the composer) never maps the messages.
  const view = createMemo(
    () => {
      changes();
      return chatViewFor(current(), settings()).read(followed());
    },
    { lazy: true },
  );
  const status = createMemo(() => followed().status);
  const running = createMemo(() => isRunning(status()));
  const queued = createMemo(() => chatViewFor(current()).queued(followed()));
  const actions = liveActions(() => chatViewFor(current()).actions(current(), sending()));
  return {
    get messages() {
      return view().messages;
    },
    get activityStatus() {
      return view().activityStatus;
    },
    get status() {
      return status();
    },
    get running() {
      return running();
    },
    get queued(): QueueItem[] {
      return queued();
    },
    get connection() {
      return view().connection;
    },
    actions,
    followed,
  };
}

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
  /** `createChat()`'s chat, or any chat whose fields are reactive. */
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
   * A checkpoint above each message the person sent: Restore asks first, stops a running turn, then takes the chat
   * back to before that message, through `actions.rewind`, and gives its text back to the composer to edit and send
   * again. With `branches`, what was rewound stays a branch once they do.
   * @default false
   */
  rewind?: boolean;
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
  tools?: ToolRenderers<UI, JSX.Element>;
  /** How each dynamic tool shows, by name, like a coding agent's `fileChange`: `harnessTools()` sets them. */
  dynamic?: DynamicToolRenderers<JSX.Element>;
  /** How each `data-*` part shows, by name without `data-`. Data parts without one render nothing. */
  data?: DataRenderers<UI, JSX.Element>;
  /** Always allow rules and request expiry, from `createApprovalRules`. A tool offers Always allow with `always`. */
  approvals?: ApprovalRules;
  /**
   * Folds each assistant turn's work, everything up to its last tool call, into one Step Group whose line names it
   * and how long it took. It folds a second after the turn finishes; the answer after the work stays out, as does
   * thinking while it streams. On unless `false`; an object sets Step Group's `minItems`, `maxClauses`
   * and `titleStyle` (`"time"` reads a finished turn as "Worked for 2 min", "14 steps").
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
  messageActions?: (message: ChatViewMessage<UI>) => JSX.Element;
  /** Shown under a message, after its toolbar, like a citation list or a note. */
  messageFooter?: (message: ChatViewMessage<UI>) => JSX.Element;
  /**
   * Each answer's tokens and cost under it once it settles, like "12.3K tokens · $0.04", from the `metadata` that
   * `usageMetadata` writes. Off unless `harnessTools()` turns it on.
   */
  usage?: boolean;
  /** Shown above the messages, outside the scrolling list, like the chat's title. */
  header?: JSX.Element;
  /**
   * Follows a resumable or durable stream, from `createChatConnection`, whose `fetch` the chat's transport takes:
   * Connection Status shows while it reconnects and offers Retry once it's offline, and Stop calls its `stop` first.
   */
  connection?: ChatConnection<UI>;
  /**
   * Shown while there are no messages; `false` shows none.
   * @default "How can I help?"
   */
  emptyTitle?: JSX.Element;
  emptyDescription?: JSX.Element;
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
export function ChatConversation<UI extends UIMessage>(props: ChatConversationProps<UI>) {
  // Read once per chat: a tree made inline in `branches` would be made again on every read of the prop.
  const branches = createMemo(() => branchesOf(props.chat, props.branches ?? true));
  const view = useChatView(
    () => props.chat,
    () => ({
      tools: props.tools,
      dynamic: props.dynamic,
      approvals: props.approvals,
      branches: branches(),
      connection: props.connection,
    }),
  );
  const count = createMemo(() => view.messages.length);
  const downloadChat = () => downloadText(chatMarkdown(view.messages), "chat.md", "text/markdown");
  const speech = createMemo(() =>
    props.readAloud === true ? createSpeechSynthesis() : props.readAloud || undefined,
  );
  const title = createMemo(() => (props.emptyTitle === undefined ? EMPTY_TITLE : props.emptyTitle));
  const showTitle = () => title() !== false && title() !== "" && title() !== null;
  const description = createMemo(() => props.emptyDescription);
  const header = createMemo(() => props.header);
  const starters = () => (props.starters?.length ? props.starters : undefined);
  const last = () => view.messages.at(-1);
  const offered = createMemo(() => {
    const message = last();
    const list =
      props.followUps &&
      !view.running &&
      // As the composer's Send: nothing is offered while the turn waits on the person, like for an approval.
      !chatViewFor(props.chat).waiting(props.chat) &&
      message?.role === "assistant" &&
      message.status === "complete"
        ? followUpsOf(message, props.followUps)
        : undefined;
    return list?.length ? list : undefined;
  });
  const changes = createMemo(() => {
    const value = props.changes ?? true;
    return value === false ? undefined : value === true ? NO_CHANGES : (value as ChatChanges);
  });
  const virtualize = untrack(() => props.virtualize ?? true);
  const controller = untrack(() => props.controller) ?? createConversationController();
  const searchMessages = createSearchMessages();
  const [marks, setMarks] = createSignal<readonly number[]>([]);
  const finder = createMemo((): ChatSearch | undefined =>
    props.search === false ? undefined : typeof props.search === "object" ? props.search : {},
  );
  // The virtualizer asks for keys and estimates by index, reading the newest messages.
  const rowKey = (index: number) => {
    const message = untrack(() => view.messages[index]);
    return message ? (message.branch?.key ?? message.id) : String(index);
  };
  const estimateRow = (index: number) =>
    untrack(() => rowEstimate(view.messages[index], props.group !== false));
  const turnStart = (index: number) => untrack(() => view.messages[index]?.role === "user");
  const turnsOf = createMinimapTurnStart();
  const minimapTurnStart = createMemo(() => (props.minimap ? turnsOf(view.messages) : undefined));
  const defaultTurnPreview = (index: number) => untrack(() => chatTurnPreview(view.messages, index));
  const newSinceOf = createNewSince();
  const newSince = () => newSinceOf(view.messages, { id: props.lastSeenId, at: props.lastSeenAt });
  const Row = (row: { message: ChatViewMessage; index: number }) => (
    <ChatRow
      message={row.message}
      index={row.index}
      since={row.index === newSince()}
      later={
        props.rewind && row.message.role === "user" && row.message.revisable
          ? Math.max(0, view.messages.length - 1 - row.index)
          : undefined
      }
      editNote={
        row.message.role === "user" && row.message.revisable
          ? () => editNote(view.messages, row.message.id, branches() !== undefined)
          : undefined
      }
      followUps={row.message === last() ? offered() : undefined}
      actions={view.actions}
      extensions={props.extensions}
      markdownComponents={props.markdownComponents}
      tools={props.tools as Renderers["tools"]}
      dynamic={props.dynamic}
      data={props.data as Renderers["data"]}
      group={props.group}
      changes={changes()}
      copy={props.copy ?? true}
      actionsVisibility={props.actionsVisibility}
      speech={speech()}
      downloadChat={downloadChat}
      onFeedback={props.onFeedback}
      messageActions={props.messageActions as RowExtras["messageActions"]}
      messageFooter={props.messageFooter as RowExtras["messageFooter"]}
      usage={props.usage ?? false}
    />
  );
  return (
    <Conversation
      messageCount={count()}
      virtualize={virtualize}
      rowKey={rowKey}
      estimateRow={estimateRow}
      turnStart={props.anchorTurns === false ? undefined : turnStart}
      minimapTurnStart={minimapTurnStart()}
      turnPreview={props.turnPreview ?? defaultTurnPreview}
      activity={
        props.announceActivity
          ? {
              thread: props.chat.id,
              status: view.activityStatus,
            }
          : undefined
      }
      newSince={newSince()}
      controller={controller}
      marks={finder() ? marks() : undefined}
      positionKey={props.positionKey === false ? undefined : (props.positionKey ?? props.chat.id)}
      positions={props.positionKey === false ? undefined : positions}
      data-kind-chat=""
      {...omit(
        props,
        "chat",
        "virtualize",
        "search",
        "positionKey",
        "announceActivity",
        "anchorTurns",
        "turnPreview",
        "rewind",
        "lastSeenAt",
        "lastSeenId",
        "controller",
        "extensions",
        "markdownComponents",
        "tools",
        "dynamic",
        "data",
        "approvals",
        "group",
        "branches",
        "connection",
        "changes",
        "copy",
        "actionsVisibility",
        "readAloud",
        "onFeedback",
        "messageActions",
        "messageFooter",
        "usage",
        "header",
        "emptyTitle",
        "emptyDescription",
        "starters",
        "followUps",
      )}
    >
      <Show when={header() !== undefined}>
        <div data-chat-header="">{header()}</div>
      </Show>
      <Show when={finder()}>
        {(search) => (
          <ConversationSearch
            messages={searchMessages(view.messages)}
            conversation={controller}
            shortcut={search().shortcut ?? "mod+f"}
            label={search().label}
            onMarksChange={(indexes) => setMarks(indexes)}
            extensions={props.extensions}
          />
        )}
      </Show>
      <ConversationViewport>
        <ConversationContent>
          {(state) => (
            <>
              {/* Earlier messages keep their objects, so a streamed chunk updates only the last row. Rows are keyed by
                  their message's versions, so switching keeps the row and its focus; virtualized, by index, so each
                  measurement stays with its row. */}
              <ConversationEarlier />
              <Show
                when={virtualize}
                fallback={
                  <For each={view.messages} keyed={(message) => message.branch?.key ?? message.id}>
                    {(message, index) => <Row message={message()} index={index()} />}
                  </For>
                }
              >
                <For each={state.rows} keyed={(shown) => shown.index}>
                  {(shown) => (
                    <Show when={view.messages[shown().index]}>
                      {(message) => <Row message={message()} index={shown().index} />}
                    </Show>
                  )}
                </For>
              </Show>
              <Show when={showTitle() || description() !== undefined || starters()}>
                <ConversationEmpty>
                  <Show when={showTitle()}>
                    <ConversationEmptyTitle>{title()}</ConversationEmptyTitle>
                  </Show>
                  <Show when={description() !== undefined}>
                    <ConversationEmptyDescription>{description()}</ConversationEmptyDescription>
                  </Show>
                  <Show when={starters()}>
                    {(list) => <ChatStartersRow starters={list()} actions={view.actions} />}
                  </Show>
                </ConversationEmpty>
              </Show>
              <ConversationSkeleton />
              <ConversationLoading />
              <ConversationError />
            </>
          )}
        </ConversationContent>
      </ConversationViewport>
      <ConversationJump />
      <Show when={finder() || props.turnMarks?.length || props.minimap}>
        <ConversationMarks />
      </Show>
      <Show when={view.connection}>
        {(state) => (
          // Retry only once the transport has given up: while it reconnects, another try would race it.
          <ConnectionStatus
            state={state().state}
            resuming={state().resuming}
            onRetry={state().state === "offline" ? () => props.connection?.reconnect(props.chat) : undefined}
          />
        )}
      </Show>
    </Conversation>
  );
}

/** Prompts a press sends: the starters while the chat is empty, or the follow-ups under the last answer. */
function ChatStartersRow(props: { starters: ChatStarters; actions: ChatActions; followUps?: boolean }) {
  return (
    <Suggestion
      {...(props.followUps ? { "data-chat-follow-ups": "" } : { "data-chat-starters": "" })}
      label={props.followUps ? "Follow-ups" : "Starters"}
      layout="wrap"
      suggestions={starterItems(props.starters)}
      onPick={(id) => {
        const text = starterPrompt(props.starters, id);
        if (text) void props.actions.submit({ text }).catch(() => {});
      }}
    />
  );
}

/** What every row takes beside its message: the defaults it shows and the host's additions. */
type RowExtras = {
  changes: ChatChanges | undefined;
  copy: boolean;
  actionsVisibility: MessageActionsVisibility | undefined;
  speech: SpeechOutput | undefined;
  downloadChat: () => void;
  onFeedback: ((messageId: string, rating: FeedbackRating) => void) | undefined;
  messageActions: ((message: ChatViewMessage) => JSX.Element) | undefined;
  messageFooter: ((message: ChatViewMessage) => JSX.Element) | undefined;
  usage: boolean;
};

const REWIND_SCOPES: CheckpointScope[] = ["conversation"];

function ChatRow(
  props: {
    message: ChatViewMessage;
    index: number;
    /** Read as an edit starts, so a new message doesn't update every row. */
    editNote: (() => string | undefined) | undefined;
    followUps: ChatStarters | undefined;
    actions: ChatActions;
    group?: ChatGroup | undefined;
    /** Whether the message is the first new since the reader's last visit. */
    since: boolean;
    /** With `rewind`, how many messages came after this one, which restoring its checkpoint removes. */
    later?: number | undefined;
  } & Renderers &
    RowExtras,
) {
  const user = () => props.message.role === "user";
  const files = createMemo(() => (user() ? fileItems(props.message.parts as ChatViewPart[]) : []), {
    equals: sameFiles,
  });
  const live = createMemo(() => streams(props.message));
  const markdown = createMemo(() => messageText(props.message));
  // Copy writes an answer's plain text; More keeps the Markdown.
  const text = createMemo(() => {
    const value = markdown();
    return value === undefined || user() ? value : searchText(value);
  });
  const feedback = () => !user() && props.onFeedback;
  const spent = () =>
    props.usage && !user() && !live() ? usageText(props.message.summary ?? {}) : undefined;
  return (
    <ConversationRow value={props.message.branch?.key ?? props.message.id} index={props.index}>
      <Show when={props.since}>
        <ConversationNewSince index={props.index} />
      </Show>
      <Show when={props.later !== undefined}>
        <Checkpoint
          data-chat-checkpoint=""
          scopes={REWIND_SCOPES}
          laterMessages={props.later}
          restoreText={markdown()}
          onRestore={() => props.actions.rewind(props.message.id)}
        />
      </Show>
      <Message
        aria-label={user() ? "Your message" : "Assistant message"}
        messageRole={props.message.role}
        status={props.message.status}
        error={props.message.error?.message}
        onRetry={() => props.actions.retry(props.message.id)}
        delivery={props.message.delivery}
        onResend={
          props.message.delivery === "not-sent" ? () => props.actions.resend(props.message.id) : undefined
        }
        text={text()}
        markdown={markdown() || undefined}
        onDownloadChat={props.downloadChat}
        actionsVisibility={props.actionsVisibility}
        speech={user() ? undefined : props.speech}
        editNote={props.editNote}
        branchIndex={props.message.revisable ? props.message.branch?.index : undefined}
        branchCount={props.message.revisable ? props.message.branch?.count : undefined}
        branchDisabled={props.message.revisable ? props.message.branch?.disabled : undefined}
        onBranchChange={
          props.message.revisable ? (at) => void props.actions.switchBranch(props.message.id, at) : undefined
        }
        onEdit={
          props.message.revisable && user()
            ? (text) => void props.actions.edit(props.message.id, text).catch(() => {})
            : undefined
        }
        onRegenerate={
          props.message.revisable && !user()
            ? () => void props.actions.regenerate(props.message.id).catch(() => {})
            : undefined
        }
      >
        {/* A person's files sit above their bubble, so they stay in view while it's edited, and go with the edit. */}
        <Show when={files().length > 0}>
          <Attachments data-chat-files="" aria-label="Files" items={files()} />
        </Show>
        <MessageContent>
          <ChatParts
            parts={props.message.parts as ChatViewPart[]}
            actions={props.actions}
            extensions={props.extensions}
            markdownComponents={props.markdownComponents}
            tools={props.tools}
            dynamic={props.dynamic}
            data={props.data}
            summary={props.group === false ? undefined : props.message.summary}
            group={props.group}
            live={live()}
            files={!user()}
            artifacts
          />
        </MessageContent>
        <Show when={!user() && !live() && props.changes}>
          {(changes) => (
            // Keyed by the version, so another version of the answer doesn't take this one's decisions.
            <Show when={props.message.id} keyed>
              <ChatTurnChanges
                message={props.message}
                tools={props.tools}
                dynamic={props.dynamic}
                changes={changes()}
              />
            </Show>
          )}
        </Show>
        <Show when={user() && props.message.revisable}>
          <MessageEditor />
        </Show>
        <Show when={spent()}>{(text) => <p data-chat-usage="">{text()}</p>}</Show>
        {/* Actions show once the message settles, so a streamed chunk builds none of them. More always has Download chat. */}
        <Show when={!live()}>
          <MessageToolbar>
            <Show when={props.message.revisable}>
              <MessageBranch>
                <MessageBranchPrevious />
                <MessageBranchLabel />
                <MessageBranchNext />
              </MessageBranch>
            </Show>
            <KindToolbar aria-label="Message actions">
              <Show when={props.copy}>
                <MessageCopy>
                  <KindToolbarButton aria-label="Copy" />
                </MessageCopy>
              </Show>
              <Show when={!user() && props.speech}>
                <MessageReadAloud />
              </Show>
              <Show when={props.message.revisable}>
                <Show
                  when={user()}
                  fallback={
                    <MessageRegenerate>
                      {(regenerate) => <KindToolbarButton aria-label="Regenerate" {...regenerate} />}
                    </MessageRegenerate>
                  }
                >
                  <MessageEdit>
                    <KindToolbarButton aria-label="Edit" />
                  </MessageEdit>
                </Show>
              </Show>
              <MessageMore>{(more) => <KindToolbarButton aria-label="More actions" {...more} />}</MessageMore>
              {props.messageActions?.(props.message)}
            </KindToolbar>
            <Show when={feedback()}>
              {(rate) => (
                <Feedback
                  label="Rate this answer"
                  onRatingChange={(rating) => rate()(props.message.id, rating)}
                />
              )}
            </Show>
          </MessageToolbar>
        </Show>
        {props.messageFooter?.(props.message)}
        <MessageDelivery />
        <MessageOutcome />
      </Message>
      <Show when={props.followUps}>
        {(list) => <ChatStartersRow starters={list()} actions={props.actions} followUps />}
      </Show>
    </ConversationRow>
  );
}

const NO_CHANGES: ChatChanges = {};

/** The files a finished turn changed, folded under it: "3 files changed +12 −3" with Review. */
function ChatTurnChanges(props: {
  message: ChatViewMessage;
  tools: Renderers["tools"];
  dynamic: Renderers["dynamic"];
  changes: ChatChanges;
}) {
  const [decided, setDecided] = createSignal<ChatChangeDecisions>({});
  const turn = createMemo(
    () =>
      props.changes.files?.(props.message) ??
      turnChanges(props.message, { tools: props.tools, dynamic: props.dynamic }),
  );
  const files = createMemo(() => withDecisions(turn(), decided()));
  // The row keeps a decision once your call resolves, so Diff shows Kept or Undone without new files from you.
  const run = (handler: ChatChanges["onKeep"], decision: "kept" | "undone") =>
    handler &&
    (async (target: DiffTarget) => {
      await handler(target as ChatChangeTarget, props.message);
      setDecided((current) => decide(current, turn(), target, decision));
    });
  const onReview = () => props.changes.onReview;
  return (
    <Show when={files().length > 0}>
      <ChangeReview
        data-chat-changes=""
        collapsible
        files={files()}
        onKeep={run(props.changes.onKeep, "kept")}
        onUndo={run(props.changes.onUndo, "undone")}
        expanded={onReview() ? false : undefined}
        onExpandedChange={
          onReview()
            ? (expanded: boolean) => {
                if (expanded) onReview()?.(files(), props.message);
              }
            : undefined
        }
      />
    </Show>
  );
}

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
  tools?: ToolRenderers<UI, JSX.Element> | undefined;
  /** How each dynamic tool shows, by name, like a coding agent's `fileChange`. */
  dynamic?: DynamicToolRenderers<JSX.Element> | undefined;
  /** How each `data-*` part shows, by name without `data-`. Data parts without one render nothing. */
  data?: DataRenderers<UI, JSX.Element> | undefined;
  /** Folds the turn's work into one Step Group, from the message's `summary`. On unless `false`. */
  group?: ChatGroup | undefined;
}

const sameFiles = (a: AttachmentItem[], b: AttachmentItem[]) =>
  a.length === b.length &&
  a.every(
    (file, index) =>
      file.id === b[index]?.id &&
      file.name === b[index]?.name &&
      file.mediaType === b[index]?.mediaType &&
      file.url === b[index]?.url,
  );

const sameSources = (a: Source[], b: Source[]) =>
  a.length === b.length &&
  a.every(
    (source, index) =>
      source.id === b[index]?.id &&
      source.title === b[index]?.title &&
      source.url === b[index]?.url &&
      source.mediaType === b[index]?.mediaType,
  );

/**
 * One message's parts: text as Markdown, reasoning as Reasoning, each tool call through its renderer or as a Tool,
 * its files as Attachments before them and its sources as one Sources after them. Data parts render through `data`.
 */
export function ChatMessageParts<UI extends UIMessage>(props: ChatMessagePartsProps<UI>) {
  return (
    <ChatParts
      parts={props.message.parts as ChatViewPart[]}
      actions={props.actions}
      extensions={props.extensions}
      markdownComponents={props.markdownComponents}
      tools={props.tools as Renderers["tools"]}
      dynamic={props.dynamic}
      data={props.data as Renderers["data"]}
      summary={props.group === false ? undefined : props.message.summary}
      group={props.group}
      live={streams(props.message)}
      artifacts
    />
  );
}

const fileItems = (parts: ChatViewPart[]): AttachmentItem[] =>
  parts.flatMap((part) =>
    part.type === "file" ? [{ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url }] : [],
  );

function ChatParts(
  props: {
    parts: ChatViewPart[];
    actions: ChatActions;
    summary?: TurnSummary | undefined;
    group?: ChatGroup | undefined;
    live?: boolean;
    files?: boolean;
    artifacts?: boolean;
  } & Renderers,
) {
  const parts = createMemo(() => props.parts);
  const files = createMemo(() => (props.files === false ? [] : fileItems(parts())), { equals: sameFiles });
  const sources = createMemo(() => parts().flatMap((part) => (part.type === "source" ? [part.source] : [])), {
    equals: sameSources,
  });
  const split = createMemo(() =>
    props.summary ? workParts(parts(), props.live) : { work: [], after: parts() },
  );
  const shown = (each: () => ChatViewPart[]) => (
    <For each={each()} keyed={(part) => part.id}>
      {(part) => (
        <ChatPart
          part={part()}
          actions={props.actions}
          extensions={props.extensions}
          markdownComponents={props.markdownComponents}
          tools={props.tools}
          dynamic={props.dynamic}
          data={props.data}
        />
      )}
    </For>
  );
  const options = () => chatGroup(props.group);
  const artifacts = createMemo(() =>
    props.artifacts ? artifactsOf(parts(), { tools: props.tools, dynamic: props.dynamic }) : [],
  );
  return (
    <>
      <Show when={files().length > 0}>
        <Attachments aria-label="Files" items={files()} />
      </Show>
      <Show when={props.summary && split().work.length > 0 ? props.summary : undefined}>
        {(summary) => (
          <StepGroup
            status={summary().status}
            items={summary().items}
            kinds={summary().kinds}
            durationSeconds={summary().durationSeconds}
            minItems={options()?.minItems}
            maxClauses={options()?.maxClauses}
            titleStyle={options()?.titleStyle}
          >
            {shown(() => split().work)}
          </StepGroup>
        )}
      </Show>
      {shown(() => split().after)}
      <For each={artifacts()} keyed={(artifact) => artifact.step.call.toolCallId}>
        {(artifact) => (
          <ChatArtifact step={artifact().step} renderer={artifact().renderer} actions={props.actions} />
        )}
      </For>
      <Show when={sources().length > 0}>
        <Sources sources={sources()} />
      </Show>
    </>
  );
}

function ChatArtifact(props: ReturnType<typeof artifactsOf<JSX.Element>>[number] & { actions: ChatActions }) {
  // The host's nodes are made again only when the call changes, as a tool's `render` is.
  const given = createMemo(() => toolRendererProps(props.step, props.actions), {
    equals: (a, b) => JSON.stringify([a.status, a.call]) === JSON.stringify([b.status, b.call]),
  });
  return <div data-chat-artifact="">{props.renderer.artifact?.(given())}</div>;
}

type PartOf<Type extends ChatViewPart["type"]> = Extract<ChatViewPart, { type: Type }>;

function ChatPart(props: { part: ChatViewPart; actions: ChatActions } & Renderers) {
  const of = <Type extends ChatViewPart["type"]>(type: Type) =>
    props.part.type === type ? (props.part as PartOf<Type>) : undefined;
  const tool = () => {
    const part = of("step");
    return part?.step.kind === "tool" ? part.step : undefined;
  };
  // Read in `Match`'s plain children, which it tracks, so a data part updated in place renders again, and only then.
  const dataPart = createMemo(
    () => {
      const part = of("data");
      if (!part || !props.data || !Object.hasOwn(props.data, part.name)) return undefined;
      const render = props.data[part.name];
      return render && { render, id: part.id, data: part.data };
    },
    {
      equals: (a, b) =>
        a?.render === b?.render && a?.id === b?.id && JSON.stringify(a?.data) === JSON.stringify(b?.data),
    },
  );
  return (
    <Switch>
      <Match when={of("text")}>
        {(part) => (
          <Markdown
            data-message-text=""
            source={part().text}
            streaming={part().state === "streaming"}
            extensions={props.extensions}
            components={props.markdownComponents}
          />
        )}
      </Match>
      <Match when={of("reasoning")}>
        {(part) => (
          <Reasoning
            status={part().state === "streaming" ? "running" : "complete"}
            text={part().text}
            extensions={props.extensions}
            components={props.markdownComponents}
          />
        )}
      </Match>
      <Match when={dataPart()}>
        {dataPart()?.render({ id: dataPart()?.id ?? "", data: dataPart()?.data })}
      </Match>
      <Match when={tool()}>
        {(step) => (
          <ChatTool
            step={step()}
            actions={props.actions}
            extensions={props.extensions}
            markdownComponents={props.markdownComponents}
            tools={props.tools}
            dynamic={props.dynamic}
            data={props.data}
          />
        )}
      </Match>
    </Switch>
  );
}

type ToolStep = Extract<Extract<ChatViewPart, { type: "step" }>["step"], { kind: "tool" }>;

function ChatTool(props: { step: ToolStep; actions: ChatActions } & Renderers) {
  // A memo, so a chunk that maps the step again doesn't make the host's `render` nodes again.
  const renderer = createMemo((): ToolRenderer<UIMessage, string, JSX.Element> | undefined =>
    rendererFor({ tools: props.tools, dynamic: props.dynamic }, props.step.call),
  );
  const approval = () => props.step.call.approval;
  const approve = (decision: { reason?: string }) => {
    const current = approval();
    return current && props.actions.approve(current, decision);
  };
  const deny = (decision: { reason?: string }) => {
    const current = approval();
    return current && props.actions.deny(current, decision);
  };
  const always = (decision: { reason?: string }) => {
    const current = approval();
    return current && props.actions.alwaysAllow(current, decision);
  };
  // A chunk elsewhere in the message maps the step again; the host's nodes are made again only when the call changes.
  const given = createMemo(() => toolRendererProps(props.step, props.actions), {
    equals: (a, b) => JSON.stringify([a.status, a.call]) === JSON.stringify([b.status, b.call]),
  });
  const onRetry = createMemo(() => {
    const retry = renderer()?.retry;
    return retry && (() => retry(toolRendererProps(props.step, props.actions)));
  });
  const shown = createMemo(() => toolDisplay(renderer(), props.step, props.actions));
  const of = <Kind extends ReturnType<typeof shown>["kind"]>(kind: Kind) => {
    const current = shown();
    return current.kind === kind ? (current as Extract<typeof current, { kind: Kind }>) : undefined;
  };
  const toolBody = createMemo(() => {
    const tool = of("tool");
    return tool && (tool.files || tool.output) ? tool : undefined;
  });
  const decide = {
    onApprove: approve,
    onDeny: deny,
    get onAlwaysAllow() {
      return props.step.alwaysScope ? always : undefined;
    },
    get alwaysTarget() {
      return props.step.call.name;
    },
    get alwaysScope() {
      return props.step.alwaysScope;
    },
    get risk() {
      return renderer()?.risk;
    },
    get riskText() {
      return renderer()?.riskText;
    },
  };
  const trigger = () => (
    <ToolTrigger>
      <ToolIcon />
      <ToolTitle />
      <ToolMeta />
    </ToolTrigger>
  );
  return (
    <Switch
      fallback={
        <Tool
          call={of("tool")?.call ?? props.step.call}
          error={props.step.error}
          onRetry={onRetry()}
          {...decide}
        />
      }
    >
      <Match when={of("render")}>{renderer()?.render?.(given())}</Match>
      <Match when={of("terminal")}>
        {(shown) => (
          <Terminal
            command={shown().terminal.command}
            output={shown().terminal.output}
            exitCode={shown().terminal.exitCode}
            status={shown().terminal.status}
            resizable={shown().terminal.resizable}
            outputHeight={shown().terminal.outputHeight}
            onOutputHeightChange={shown().terminal.onOutputHeightChange}
            approval={approval()}
            {...decide}
          />
        )}
      </Match>
      <Match when={of("plan")}>
        {(shown) => <Plan items={shown().plan.items} label={shown().plan.label} />}
      </Match>
      <Match when={of("subagent")}>
        {(shown) => (
          <Subagent
            label={shown().subagent.label}
            agentName={shown().subagent.agentName}
            status={shown().subagent.status}
            result={shown().subagent.result}
          >
            <Show when={shown().parts.length > 0}>
              <ChatParts
                parts={shown().parts}
                actions={props.actions}
                extensions={props.extensions}
                markdownComponents={props.markdownComponents}
                tools={props.tools}
                dynamic={props.dynamic}
                data={props.data}
              />
            </Show>
          </Subagent>
        )}
      </Match>
      <Match when={of("question")}>
        {(shown) => (
          <Question
            questions={shown().question.questions}
            submitted={shown().question.submitted}
            onSubmit={shown().question.onSubmit}
            onSkip={shown().question.onSkip}
          />
        )}
      </Match>
      <Match when={of("row")}>
        {(shown) => (
          <Tool call={props.step.call} error={props.step.error}>
            {trigger()}
            <Show when={shown().detail}>
              {(detail) => (
                <ToolContent>
                  <Markdown
                    source={detail()}
                    extensions={props.extensions}
                    components={props.markdownComponents}
                  />
                </ToolContent>
              )}
            </Show>
          </Tool>
        )}
      </Match>
      <Match when={toolBody()}>
        {(shown) => (
          <Tool call={props.step.call} error={props.step.error} onRetry={onRetry()} {...decide}>
            {trigger()}
            <ToolContent>
              <Show when={shown().files} fallback={<ToolInput />}>
                {(files) => <Diff files={files()} />}
              </Show>
              <Show when={renderer()?.output} fallback={shown().files ? null : <ToolOutput />}>
                {(output) => (
                  <ToolOutput>{given().call.output !== undefined && output()(given())}</ToolOutput>
                )}
              </Show>
              <ToolError />
              <ToolRetry />
            </ToolContent>
            <ToolApproval />
          </Tool>
        )}
      </Match>
    </Switch>
  );
}

export type ChatComposerProps<UI extends UIMessage = UIMessage> = Omit<
  ComposerProps,
  "onSubmit" | "onStop" | "running" | "onSteer" | "steerModes" | "history" | "draftKey"
> & {
  /** `createChat()`'s chat, or any chat whose fields are reactive. */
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
  above?: JSX.Element;
  /** Shown after Attach, beside the defaults, like a Model Control or an Approval Mode. */
  controls?: JSX.Element;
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
 * field.
 */
export function ChatComposer<UI extends UIMessage>(props: ChatComposerProps<UI>) {
  const view = chatView(
    () => props.chat,
    undefined,
    () => ({ queue: props.queue, steer: props.steer }),
  );
  // While the turn waits on the person, Send queues, or without a queue nothing sends until they answer.
  const waiting = createMemo(() => chatViewFor(props.chat).waiting(view.followed()));
  const sends = createMemo(() =>
    composerSends(view.actions, { queue: props.queue, steer: props.steer !== undefined, waiting: waiting() }),
  );
  const history = createMemo(() =>
    props.history === false ? undefined : (props.history ?? chatViewFor(props.chat).history(view.followed())),
  );
  const usage = createMemo(() =>
    props.contextSize ? chatViewFor(props.chat).usage(view.followed()) : undefined,
  );
  // The settings aren't reactive: a change of theirs reads `pending` again.
  const [settingsChanged, settingsChange] = createSignal(undefined, { equals: false });
  createEffect(
    () => props.settings,
    (settings) => settings?.subscribe(() => settingsChange(undefined)),
  );
  const pending = createMemo(() => {
    settingsChanged();
    return props.settings?.pending(props.chat) ?? false;
  });
  return (
    <Composer
      running={view.running || waiting()}
      onSubmit={view.actions.submit}
      onStop={waiting() ? undefined : view.actions.stop}
      onSteer={sends()?.onSteer}
      steerModes={sends()?.steerModes}
      history={history()}
      draftKey={props.draftKey === false ? undefined : (props.draftKey ?? props.chat.id)}
      draftStorage={drafts}
      focusOnOpen
      focusOnPaste
      data-kind-chat=""
      {...omit(
        props,
        "chat",
        "queue",
        "steer",
        "placeholder",
        "above",
        "controls",
        "history",
        "draftKey",
        "contextSize",
        "settings",
        "children",
      )}
    >
      {props.children ?? (
        <>
          <Show when={props.queue}>
            <Queue
              label="Queued messages"
              items={view.queued}
              onSend={view.actions.sendQueuedNow}
              onEdit={view.actions.editQueued}
              onRemove={view.actions.removeQueued}
            />
          </Show>
          {props.above}
          <ComposerAttachments />
          <ComposerInput aria-label="Prompt" placeholder={props.placeholder} />
          <div data-chat-composer-controls="">
            <ComposerAttach />
            {props.controls}
            <Show when={usage()}>
              {(shown) => (
                <ContextMeter
                  used={(shown().context.input ?? 0) + (shown().context.output ?? 0)}
                  total={props.contextSize ?? 0}
                  usage={shown().thread}
                  cost={shown().cost}
                  currency={shown().currency}
                />
              )}
            </Show>
          </div>
          <Show when={pending()}>
            <Status status="pending" label="Applies to your next message" data-chat-settings-note="" />
          </Show>
          <ComposerSubmit />
          <ComposerStop />
          <ComposerSendMenu />
        </>
      )}
    </Composer>
  );
}

// Under an owner of the threads' own, so a chat made in an effect or a component's body outlives it, as runs do.
const chatWatcher = (host: Owner | null) => (chat: ChatLike, changed: () => void) =>
  runWithOwner(host, () =>
    createRoot((dispose) => {
      createEffect(
        () => {
          const { messages, status, error } = chat;
          return [status, error, messages.length, messages.at(-1)];
        },
        () => changed(),
      );
      return dispose;
    }),
  );

const readChat = <UI extends UIMessage>(chat: ChatLike<UI>) =>
  untrack(() => ({
    messages: chat.messages,
    status: chat.status,
    error: chat.error,
    sendMessage: chat.sendMessage,
    addToolApprovalResponse: (response: Parameters<ChatLike<UI>["addToolApprovalResponse"]>[0]) =>
      chat.addToolApprovalResponse(response),
  }));

/** What `useChatThreads` returns: the threads now, read reactively, and what to do with them. */
export type ChatThreadsResult<Chat> = Readonly<ChatThreadsState<Chat>> &
  Omit<Threads<Chat>, "get" | "subscribe" | "destroy">;

/**
 * Threads over your chat store, a chat per thread you open, so a run keeps going when the person switches. `chat`
 * makes a thread's `createChat({ id, messages, transport })`. Its fields are getters: pass `threads.chat` to
 * `ChatConversation` and `ChatComposer`, and the result to `ChatThreads`. The options are read once.
 */
export function useChatThreads<UI extends UIMessage, Chat extends ChatLike<UI>>(
  options: ChatThreadsOptions<UI, Chat>,
): ChatThreadsResult<Chat> {
  const host = runWithOwner(null, () => createRoot(() => getOwner()));
  const threads = createChatThreads<UI, Chat>(options, chatWatcher(host), readChat);
  const [state, setState] = createSignal(threads.get());
  onCleanup(threads.subscribe(() => setState(threads.get())));
  const { open, create, rename, remove, search, refresh } = threads;
  const result = { open, create, rename, remove, search, refresh };
  for (const key of Object.keys(threads.get()))
    Object.defineProperty(result, key, {
      enumerable: true,
      get: () => state()[key as keyof ChatThreadsState<Chat>],
    });
  return result as ChatThreadsResult<Chat>;
}

export type ChatThreadsProps = Omit<
  ThreadListProps,
  "threads" | "value" | "status" | "onSelect" | "onNew" | "onRename" | "onDelete" | "onLoadMore" | "hasMore"
> & {
  /** `useChatThreads()`'s return. */
  threads: ChatThreadsResult<unknown>;
};

/** A Thread List over `useChatThreads`: each row's run, New chat, and Rename and Delete when your store has them. */
export function ChatThreads(props: ChatThreadsProps) {
  const rename = () => props.threads.rename;
  const remove = () => props.threads.remove;
  return (
    <ThreadList
      threads={props.threads.threads}
      value={props.threads.value}
      status={props.threads.status}
      onSelect={(id) => void props.threads.open(id)}
      onNew={() => props.threads.create()}
      onRename={rename() && ((id, { title }) => rename()?.(id, title))}
      onDelete={remove() && ((id) => remove()?.(id))}
      onLoadMore={({ reason }) => {
        if (reason === "retry-press") void props.threads.refresh();
      }}
      {...omit(props, "threads")}
    />
  );
}
