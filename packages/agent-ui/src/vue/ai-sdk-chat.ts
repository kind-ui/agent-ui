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
  type ChatRun,
  type ChatThreadsOptions,
  type ChatThreadsState,
  createChatThreads,
  type ChatThreads as Threads,
} from "@kind-ui/agent-ui/adapters/ai-sdk/threads";
import {
  type AttachmentItem,
  type CheckpointScope,
  type ConversationController,
  type ConversationOptions,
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
  type ComputedRef,
  computed,
  defineComponent,
  effectScope,
  Fragment,
  getCurrentScope,
  h,
  isReadonly,
  isRef,
  type MaybeRefOrGetter,
  onScopeDispose,
  type PropType,
  type Slot,
  type SlotsType,
  shallowRef,
  toValue,
  type VNodeChild,
  watch,
} from "vue";
import { Attachments } from "./attachments.js";
import { ChangeReview } from "./change-review.js";
import { Checkpoint } from "./checkpoint.js";
import {
  Composer,
  ComposerAttach,
  ComposerAttachments,
  ComposerInput,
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
import { ThreadList } from "./thread-list.js";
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
 * Renderers for a coding agent's built-in tools, from the AI SDK's harnesses: bind them onto `ChatConversation`,
 * `v-bind="harnessTools()"`.
 */
export const harnessTools = () => harnessRenderers<VNodeChild>();

/**
 * Types a renderer for each of the chat's tools, by name: `defineToolRenderers<ChatMessage>()({ read_file: … })`.
 * Each reads its tool's typed input and output, and a name the chat's tools don't have is a type error. `output`
 * and `render` return what a render function does, like `h(WeatherCard, output)`.
 */
export const defineToolRenderers = <UI extends UIMessage>() => defineRenderers<UI, VNodeChild>();

type Renderers = {
  extensions?: MarkdownExtension[] | undefined;
  markdownComponents?: MarkdownComponents | undefined;
  tools?: ToolRenderers<UIMessage, VNodeChild> | undefined;
  dynamic?: DynamicToolRenderers<VNodeChild> | undefined;
  data?: DataRenderers<UIMessage, VNodeChild> | undefined;
};

/**
 * `useChat()`'s return, whose `messages`, `status` and `error` are refs, or the deprecated `Chat`, whose are plain
 * values. Both are read through `toValue`.
 */
export type VueChat<UI extends UIMessage = UIMessage> = {
  id: MaybeRefOrGetter<string>;
  messages: MaybeRefOrGetter<readonly UI[]>;
  status: MaybeRefOrGetter<ChatLike<UI>["status"]>;
  error: MaybeRefOrGetter<Error | undefined>;
  /** `useChat({ experimental_queue: true })`'s queue. */
  experimental_queuedMessages?: MaybeRefOrGetter<readonly UI[]>;
} & Pick<
  ChatLike<UI>,
  | "sendMessage"
  | "regenerate"
  | "stop"
  | "resumeStream"
  | "clearError"
  | "addToolApprovalResponse"
  | "addToolOutput"
  | "experimental_removeQueuedMessage"
  | "experimental_sendQueuedMessageNow"
>;

/** What `useChatView` returns: the chat as the components show it, and its handlers. */
export interface ChatViewResult<UI extends UIMessage = UIMessage> {
  /** The chat's messages, mapped. Every message but the last keeps its object while it's unchanged. */
  messages: ComputedRef<ChatViewMessage<UI>[]>;
  status: ComputedRef<ChatLike<UI>["status"]>;
  /** The chat status for narration, including stops before a response arrives. */
  activityStatus: ComputedRef<ChatViewState<UI>["activityStatus"]>;
  /** The chat is sending or streaming a turn, so Composer shows Stop. */
  running: ComputedRef<boolean>;
  /** The messages waiting in the AI SDK's queue, as Queue's items. */
  queued: ComputedRef<QueueItem[]>;
  /** Where the stream stands, for Connection Status, with `connection`. */
  connection: ComputedRef<ChatConnectionState | undefined>;
  /** Stable for the component's life; they read the chat when called. */
  actions: ChatActions;
}

// The chat as the view reads it, its refs unwrapped as each field is read. A chat that isn't reactive but has
// `subscribe`, as an ACP chat, is followed through it.
function liveChat<UI extends UIMessage>(current: () => VueChat<UI>): ChatLike<UI> {
  const followed = viewChanges(() => {
    const chat = current() as Partial<Changing>;
    return typeof chat.subscribe === "function" ? (chat as Changing) : still;
  });
  return {
    get id() {
      return toValue(current().id);
    },
    get messages() {
      followed();
      return toValue(current().messages);
    },
    get status() {
      followed();
      return toValue(current().status);
    },
    get error() {
      followed();
      return toValue(current().error);
    },
    sendMessage: (message) => current().sendMessage(message),
    regenerate: (options) => current().regenerate(options),
    stop: () => current().stop(),
    resumeStream: () => current().resumeStream?.() ?? Promise.resolve(),
    // A chat with its own `setMessages` (an ACP chat) switches itself. `useChat()`'s `messages` is a ref; the
    // deprecated `Chat`'s a property. A getter or a read-only ref can't be written, so switching is refused.
    setMessages: (messages) => {
      const chat = current();
      const own = (chat as Partial<Pick<ChatLike<UI>, "setMessages">>).setMessages;
      if (typeof own === "function") own.call(chat, messages);
      else if (isRef(chat.messages) && !isReadonly(chat.messages))
        (chat.messages as { value: readonly UI[] }).value = messages;
      else if (Array.isArray(chat.messages)) (chat as { messages: readonly UI[] }).messages = messages;
      else throw new Error("The chat's messages can't be written");
    },
    clearError: () => current().clearError?.(),
    addToolApprovalResponse: (response) => current().addToolApprovalResponse(response),
    get addToolOutput() {
      const chat = current();
      const add = chat.addToolOutput;
      return add && ((output: Parameters<typeof add>[0]) => add.call(chat, output));
    },
    get experimental_queuedMessages() {
      const queued = current().experimental_queuedMessages;
      return queued === undefined ? undefined : toValue(queued);
    },
    experimental_removeQueuedMessage: (id) => current().experimental_removeQueuedMessage?.(id),
    experimental_sendQueuedMessageNow: (id) =>
      current().experimental_sendQueuedMessageNow?.(id) ?? Promise.resolve(),
  };
}

// Handlers stable for the component's life, which read the chat and `send` when called.
function chatActions<UI extends UIMessage>(
  current: () => VueChat<UI>,
  send?: () => ChatSendOptions,
): ChatActions {
  const live = liveChat(current);
  return liveActions(() => chatViewFor(current()).actions(live, send?.()));
}

type Changing = { subscribe(listener: () => void): () => void };
const still: Changing = { subscribe: () => () => {} };

// A count that changes when the view (or a connection) does without the chat, as when a steer is sent; read it to
// update then.
function viewChanges(view: () => Changing) {
  const version = shallowRef(0);
  let watched: Changing | undefined;
  let stop = () => {};
  onScopeDispose(() => stop());
  return () => {
    const current = view();
    if (current !== watched) {
      stop();
      watched = current;
      const off = current.subscribe(() => version.value++);
      stop = () => void off();
    }
    return version.value;
  };
}

/**
 * Maps `useChat()`'s return, or the deprecated `Chat`, for the components, again whenever its messages, status or
 * error change. Every component given the same chat shares one view.
 */
export function useChatView<UI extends UIMessage>(
  chat: MaybeRefOrGetter<VueChat<UI>>,
  options?: MaybeRefOrGetter<ChatViewOptions<UI> | undefined>,
): ChatViewResult<UI> {
  const current = () => toValue(chat);
  const actions = chatActions(current);
  const live = liveChat(current);
  const changes = viewChanges(() => chatViewFor(current()) as ChatView<never>);
  const read = computed(() => {
    changes();
    return chatViewFor(current(), toValue(options)).read(live);
  });
  const messages = computed(() => read.value.messages);
  const activityStatus = computed(() => read.value.activityStatus);
  // Read from the chat itself, so reading them doesn't map the messages.
  const status = computed(() => live.status);
  const queued = computed(() => chatViewFor(current()).queued(live));
  // Heard directly, so a host that reads only `connection` follows it too.
  const heard = viewChanges(() => toValue(options)?.connection ?? chatViewFor(current()));
  const connection = computed(() => {
    heard();
    return toValue(options)?.connection?.read({ status: status.value });
  });
  return {
    messages,
    status,
    activityStatus,
    running: computed(() => isRunning(status.value)),
    queued,
    connection,
    actions,
  };
}

export interface ChatConversationProps<UI extends UIMessage = UIMessage> {
  /** Announces when the assistant starts, finishes, stops, or fails. */
  announceActivity?: boolean;
  /** Message indexes to expose as turn shortcuts. */
  turnMarks?: readonly number[];
  /** `useChat()`'s return, or the deprecated `Chat`. */
  chat: VueChat<UI>;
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
  turnPreview?: ConversationOptions["turnPreview"];
  /**
   * A minimap of the chat beside the scrollbar: a line per message, each turn marked, and the part in view. Pressing
   * or dragging on it moves there.
   * @default false
   */
  minimap?: boolean;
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
  tools?: ToolRenderers<UI, VNodeChild>;
  /** How each dynamic tool shows, by name, like a coding agent's `fileChange`: `harnessTools()` sets them. */
  dynamic?: DynamicToolRenderers<VNodeChild>;
  /** How each `data-*` part shows, by name without `data-`. Data parts without one render nothing. */
  data?: DataRenderers<UI, VNodeChild>;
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
  /**
   * Each answer's tokens and cost under it once it settles, like "12.3K tokens · $0.04", from the `metadata` that
   * `usageMetadata` writes. Off unless `harnessTools()` turns it on.
   */
  usage?: boolean;
  /**
   * Follows a resumable or durable stream, from `createChatConnection`, whose `fetch` the chat's transport takes:
   * Connection Status shows while it reconnects and offers Retry once it's offline, and Stop calls its `stop` first.
   */
  connection?: ChatConnection<UI>;
  /**
   * Shown while there are no messages; `false` or `""` shows none.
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
}

type MessageSlot = (scope: { message: ChatViewMessage }) => VNodeChild;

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

const REWIND_SCOPES: CheckpointScope[] = ["conversation"];

// Earlier messages keep their objects, so a streamed chunk updates only the last row while `tools` and `data` keep
// theirs.

const ChatRow = defineComponent({
  name: "ChatRow",
  props: {
    message: { type: Object as PropType<ChatViewMessage>, required: true },
    index: { type: Number, required: true },
    /** The edit note for a message by id, read as an edit starts, so a new message doesn't update every row. */
    noteOf: { type: Function as PropType<(id: string) => string | undefined>, required: true },
    followUps: { type: Array as PropType<ChatStarters>, default: undefined },
    actions: { type: Object as PropType<ChatActions>, required: true },
    extensions: { type: Array as PropType<Renderers["extensions"]>, default: undefined },
    markdownComponents: { type: Object as PropType<MarkdownComponents>, default: undefined },
    tools: { type: Object as PropType<Renderers["tools"]>, default: undefined },
    dynamic: { type: Object as PropType<Renderers["dynamic"]>, default: undefined },
    data: { type: Object as PropType<Renderers["data"]>, default: undefined },
    group: { type: [Boolean, Object] as PropType<ChatGroup>, default: undefined },
    changes: { type: Object as PropType<ChatChanges>, default: undefined },
    copy: { type: Boolean, required: true },
    /** Whether the message is the first new since the reader's last visit. */
    since: Boolean,
    /** With `rewind`, how many messages came after this one, which restoring its checkpoint removes. */
    later: { type: Number, default: undefined },
    actionsVisibility: { type: String as PropType<MessageActionsVisibility>, default: undefined },
    speech: { type: Object as PropType<SpeechOutput>, default: undefined },
    downloadChat: { type: Function as PropType<() => void>, required: true },
    onFeedback: {
      type: Function as PropType<(messageId: string, rating: FeedbackRating) => void>,
      default: undefined,
    },
    messageActions: { type: Function as PropType<MessageSlot>, default: undefined },
    messageFooter: { type: Function as PropType<MessageSlot>, default: undefined },
    usage: { type: Boolean, required: true },
  },
  setup(props) {
    const retry = () => props.actions.retry(props.message.id);
    const rewind = () => props.actions.rewind(props.message.id);
    const resend = () => props.actions.resend(props.message.id);
    const switchBranch = (index: number) => void props.actions.switchBranch(props.message.id, index);
    const edit = (text: string) => void props.actions.edit(props.message.id, text).catch(() => {});
    const regenerate = () => void props.actions.regenerate(props.message.id).catch(() => {});
    const versions = () => {
      const { message } = props;
      const user = message.role === "user";
      return {
        branchIndex: message.branch?.index,
        branchCount: message.branch?.count,
        branchDisabled: message.branch?.disabled,
        onBranchChange: switchBranch,
        ...(user ? { onEdit: edit } : { onRegenerate: regenerate }),
      };
    };
    const texts = () => {
      const markdown = messageText(props.message);
      const user = props.message.role === "user";
      return {
        text: markdown === undefined || user ? markdown : searchText(markdown),
        markdown: markdown || undefined,
      };
    };
    const note = () => props.noteOf(props.message.id);
    const rate = (rating: FeedbackRating) => props.onFeedback?.(props.message.id, rating);
    // Actions show once the message settles, so a streamed chunk renders none of them. More always has Download chat.
    const toolbar = () => {
      const { message } = props;
      const user = message.role === "user";
      const added = props.messageActions?.({ message });
      const feedback = !user && props.onFeedback;
      if (streams(message)) return null;
      return h(MessageToolbar, null, () => [
        message.revisable ? branch() : null,
        h(KindToolbar, { "aria-label": "Message actions" }, () => [
          props.copy ? action(MessageCopy, "Copy") : null,
          !user && props.speech ? h(MessageReadAloud) : null,
          message.revisable
            ? user
              ? action(MessageEdit, "Edit")
              : action(MessageRegenerate, "Regenerate")
            : null,
          action(MessageMore, "More actions"),
          added,
        ]),
        feedback ? h(Feedback, { label: "Rate this answer", onRatingChange: rate }) : null,
      ]);
    };
    const spent = () => {
      const { message } = props;
      const text =
        props.usage && message.role !== "user" && !streams(message)
          ? usageText(message.summary ?? {})
          : undefined;
      return text ? h("p", { "data-chat-usage": "" }, text) : null;
    };
    // A stable slot, so a virtualized row that moves, which updates its part, doesn't update the message inside; the
    // message updates on its own as the props it reads change.
    return () =>
      h(
        ConversationRow,
        { value: props.message.branch?.key ?? props.message.id, index: props.index },
        stable(() => [
          props.since ? h(ConversationNewSince, { index: props.index }) : null,
          props.later !== undefined
            ? h(Checkpoint, {
                "data-chat-checkpoint": "",
                scopes: REWIND_SCOPES,
                laterMessages: props.later,
                restoreText: messageText(props.message),
                onRestore: rewind,
              })
            : null,
          h(
            Message,
            {
              "aria-label": props.message.role === "user" ? "Your message" : "Assistant message",
              messageRole: props.message.role,
              status: props.message.status,
              error: props.message.error?.message,
              onRetry: retry,
              delivery: props.message.delivery,
              onResend: props.message.delivery === "not-sent" ? resend : undefined,
              ...texts(),
              onDownloadChat: props.downloadChat,
              actionsVisibility: props.actionsVisibility,
              speech: props.message.role === "user" ? undefined : props.speech,
              editNote: props.message.role === "user" && props.message.revisable ? note : undefined,
              ...(props.message.revisable && versions()),
            },
            () => {
              const { message } = props;
              const user = message.role === "user";
              const files = user ? fileItems(message.parts as ChatViewPart[]) : [];
              return [
                // A person's files sit above their bubble, so they stay in view while it's edited, and go with the
                // edit.
                files.length > 0
                  ? h(Attachments, { "data-chat-files": "", "aria-label": "Files", items: files })
                  : null,
                h(MessageContent, null, () =>
                  chatParts(
                    message.parts as ChatViewPart[],
                    props.actions,
                    {
                      extensions: props.extensions,
                      markdownComponents: props.markdownComponents,
                      tools: props.tools,
                      dynamic: props.dynamic,
                      data: props.data,
                    },
                    props.group === false ? undefined : message.summary,
                    props.group,
                    streams(message),
                    true,
                    !user,
                  ),
                ),
                !user && props.changes && !streams(message)
                  ? h(ChatTurnChanges, {
                      // Keyed by the version, so another version of the answer doesn't take this one's decisions.
                      key: message.id,
                      message,
                      tools: props.tools,
                      dynamic: props.dynamic,
                      changes: props.changes,
                    })
                  : null,
                user && message.revisable ? h(MessageEditor) : null,
                spent(),
                toolbar(),
                props.messageFooter?.({ message }),
                h(MessageDelivery),
                h(MessageOutcome),
              ];
            },
          ),
          props.followUps ? startersRow(props.followUps, props.actions, true) : null,
        ]),
      );
  },
});

/** Prompts a press sends: the starters while the chat is empty, or the follow-ups under the last answer. */
function startersRow(starters: ChatStarters, actions: ChatActions, followUps?: boolean) {
  return h(Suggestion, {
    ...(followUps ? { "data-chat-follow-ups": "" } : { "data-chat-starters": "" }),
    label: followUps ? "Follow-ups" : "Starters",
    layout: "wrap",
    suggestions: starterItems(starters),
    onPick: (id: string) => {
      const text = starterPrompt(starters, id);
      if (text) void actions.submit({ text }).catch(() => {});
    },
  });
}

const NO_CHANGES: ChatChanges = {};

/** The files a finished turn changed, folded under it: "3 files changed +12 −3" with Review. */
const ChatTurnChanges = defineComponent({
  name: "ChatTurnChanges",
  props: {
    message: { type: Object as PropType<ChatViewMessage>, required: true },
    tools: { type: Object as PropType<Renderers["tools"]>, default: undefined },
    dynamic: { type: Object as PropType<Renderers["dynamic"]>, default: undefined },
    changes: { type: Object as PropType<ChatChanges>, required: true },
  },
  setup(props) {
    const decided = shallowRef<ChatChangeDecisions>({});
    const turn = computed(
      () =>
        props.changes.files?.(props.message) ??
        turnChanges(props.message, { tools: props.tools, dynamic: props.dynamic }),
    );
    const files = computed(() => withDecisions(turn.value, decided.value));
    // The row keeps a decision once your call resolves, so Diff shows Kept or Undone without new files from you.
    const run = (handler: ChatChanges["onKeep"], decision: "kept" | "undone") =>
      handler &&
      (async (target: DiffTarget) => {
        await handler(target as ChatChangeTarget, props.message);
        decided.value = decide(decided.value, turn.value, target, decision);
      });
    return () => {
      if (files.value.length === 0) return null;
      const { onReview } = props.changes;
      return h(ChangeReview, {
        "data-chat-changes": "",
        collapsible: true,
        files: files.value,
        onKeep: run(props.changes.onKeep, "kept"),
        onUndo: run(props.changes.onUndo, "undone"),
        ...(onReview && {
          expanded: false,
          onExpandedChange: (expanded: boolean) => {
            if (expanded) onReview(files.value, props.message);
          },
        }),
      });
    };
  },
});

// Stable slots, so a chunk in the row doesn't update the parts inside.
const stable = (render: () => VNodeChild) => ({ $stable: true, default: render });
const branch = () =>
  h(
    MessageBranch,
    null,
    stable(() => [h(MessageBranchPrevious), h(MessageBranchLabel), h(MessageBranchNext)]),
  );
const action = (
  part: typeof MessageCopy | typeof MessageEdit | typeof MessageRegenerate | typeof MessageMore,
  label: string,
) =>
  h(
    part,
    null,
    stable(() => h(KindToolbarButton, { "aria-label": label })),
  );

// Without slots of the caller's, which may change, a part's slots are marked stable, so it doesn't update when the
// component renders again.
const noSlots = (slots: object) => Object.keys(slots).length === 0;

// The caller's slots but `skip`, with `render` as the default.
function withSlots(slots: object, skip: string[], render: () => VNodeChild) {
  if (noSlots(slots)) return { $stable: true, default: render };
  return {
    ...Object.fromEntries(Object.entries(slots).filter(([name]) => !skip.includes(name))),
    default: render,
  };
}

type ChatConversationSlots = {
  /** Replaces the empty state's title, and wins over `emptyTitle`. */
  "empty-title"?: () => VNodeChild;
  /** Replaces the empty state's description, and wins over `emptyDescription`. */
  "empty-description"?: () => VNodeChild;
  /** Shown above the messages, outside the scrolling list, like the chat's title. */
  header?: () => VNodeChild;
  /** More actions for a message's toolbar, after the defaults, as `KindToolbarButton`s or components that wrap one. */
  "message-actions"?: MessageSlot;
  /** Shown under a message, after its toolbar, like a citation list or a note. */
  "message-footer"?: MessageSlot;
  render?: Slot;
};

const OWN_SLOTS = [
  "default",
  "empty-title",
  "empty-description",
  "header",
  "message-actions",
  "message-footer",
];

/**
 * The chat's messages in a Conversation, each a Message whose parts render through `ChatMessageParts`. Attributes and
 * slots but its own go to the Conversation: name it with `aria-label`.
 */
export const ChatConversation = defineComponent(
  <UI extends UIMessage>(
    props: ChatConversationProps<UI>,
    { attrs, slots }: { attrs: Record<string, unknown>; slots: Readonly<ChatConversationSlots> },
  ) => {
    // A bare `branches` attribute is `""`, since the props are listed by name.
    const given = () => ((props.branches as unknown) === "" ? true : props.branches);
    const versions = () => branchesOf(props.chat, given() ?? true);
    const { messages, running, actions, connection, activityStatus } = useChatView(
      () => props.chat,
      () => ({
        tools: props.tools,
        dynamic: props.dynamic,
        approvals: props.approvals,
        branches: versions(),
        connection: props.connection,
      }),
    );
    // Retry only once the transport has given up: while it reconnects, another try would race it.
    const status = () => {
      const state = connection.value;
      return state
        ? h(ConnectionStatus, {
            state: state.state,
            resuming: state.resuming,
            onRetry: state.state === "offline" ? () => props.connection?.reconnect(props.chat) : undefined,
          })
        : null;
    };
    const count = computed(() => messages.value.length);
    const controller =
      (attrs.controller as ConversationController | undefined) ?? createConversationController();
    const marks = shallowRef<readonly number[]>([]);
    // Listed by name, so a bare `search` attribute is `""`.
    const finder = (): ChatSearch | undefined => {
      const search = props.search as ChatSearch | boolean | "" | undefined;
      return search === false ? undefined : typeof search === "object" ? search : {};
    };
    // A computed keeps the array while every message's text stands, and the bar is its own component, so a streamed
    // chunk updates neither it nor the frame.
    const searchMessages = createSearchMessages();
    const found = computed(() => searchMessages(messages.value));
    const markMessages = (indexes: readonly number[]) => {
      marks.value = indexes;
    };
    const SearchBar = defineComponent({
      name: "ChatSearchBar",
      setup: () => () => {
        const search = finder();
        return search
          ? h(ConversationSearch, {
              messages: found.value,
              conversation: controller,
              shortcut: search.shortcut ?? "mod+f",
              label: search.label,
              onMarksChange: markMessages,
              extensions: props.extensions,
            })
          : null;
      },
    });
    // Read once, as Conversation reads it; a bare `virtualize` attribute is `""`.
    const virtualize = (props.virtualize as unknown) !== false;
    const grouped = () => props.group !== false;
    // The virtualizer asks for keys and estimates by index, reading the newest messages.
    const rowKey = (index: number) => {
      const message = messages.value[index];
      return message ? (message.branch?.key ?? message.id) : String(index);
    };
    const estimateRow = (index: number) => rowEstimate(messages.value[index], grouped());
    const turnStart = (index: number) => messages.value[index]?.role === "user";
    const defaultTurnPreview = (index: number) => chatTurnPreview(messages.value, index);
    // Listed by name, so a bare `rewind` attribute is `""`.
    const later = (message: ChatViewMessage, index: number) =>
      props.rewind !== undefined && props.rewind !== false && message.role === "user" && message.revisable
        ? Math.max(0, messages.value.length - 1 - index)
        : undefined;
    const minimap = () => props.minimap !== undefined && props.minimap !== false;
    const turnsOf = createMinimapTurnStart();
    const minimapTurnStart = computed(() => (minimap() ? turnsOf(messages.value) : undefined));
    const newSinceOf = createNewSince();
    const newSince = () => newSinceOf(messages.value, { id: props.lastSeenId, at: props.lastSeenAt });
    // Reads the newest messages when called, so the rows keep one function.
    const downloadChat = () => downloadText(chatMarkdown(messages.value), "chat.md", "text/markdown");
    const emptyPart = (
      part: typeof ConversationEmptyTitle,
      slot: (() => VNodeChild) | undefined,
      text: string | false | undefined,
    ) =>
      slot
        ? h(part, null, { default: slot })
        : text !== undefined && text !== false && text !== ""
          ? h(part, null, () => text)
          : null;
    // Listed by name, so a bare `copy` or `usage` attribute is `""`.
    const copy = () => props.copy !== false;
    const changes = () =>
      props.changes === false
        ? undefined
        : props.changes === undefined || props.changes === true || (props.changes as unknown) === ""
          ? NO_CHANGES
          : (props.changes as ChatChanges);
    // Made once for `true`, or a bare `read-aloud` attribute.
    const speech = computed(() =>
      props.readAloud === true || (props.readAloud as unknown) === ""
        ? createSpeechSynthesis()
        : props.readAloud || undefined,
    );
    const noteOf = (id: string) => editNote(messages.value, id, versions() !== undefined);
    const live = liveChat(() => props.chat);
    // As the composer's Send: nothing is offered while the turn waits on the person, like for an approval.
    const waiting = computed(() => chatViewFor(props.chat).waiting(live));
    const offered = computed(() => {
      const last = messages.value.at(-1);
      return props.followUps &&
        !running.value &&
        !waiting.value &&
        last?.role === "assistant" &&
        last.status === "complete"
        ? followUpsOf(last, props.followUps)
        : undefined;
    });
    const usage = () => props.usage !== undefined && props.usage !== false;
    // Only the content reads the messages, so a chunk updates it and the last row, not the frame. Without the
    // caller's slots its slots are stable, so a new message count doesn't update the parts inside it.
    const content = (scope?: { state: { rows: readonly { index: number }[] } }) => {
      const title = slots["empty-title"];
      const description = slots["empty-description"];
      const emptyTitle = props.emptyTitle === undefined ? EMPTY_TITLE : props.emptyTitle;
      const starters = props.starters?.length ? props.starters : undefined;
      const empty =
        title ||
        description ||
        (emptyTitle !== false && emptyTitle !== "") ||
        props.emptyDescription !== undefined ||
        starters;
      // Rows are keyed by their message's versions, so switching keeps the row and its focus; virtualized, by index, so
      // each measurement stays with its row.
      const shown = virtualize
        ? (scope?.state.rows ?? []).flatMap(({ index }) => {
            const message = messages.value[index];
            return message ? [{ message, index, key: index as string | number }] : [];
          })
        : messages.value.map((message, index) => ({
            message,
            index,
            key: (message.branch?.key ?? message.id) as string | number,
          }));
      return [
        h(ConversationEarlier, { key: "earlier" }),
        ...shown.map(({ message, index, key }) =>
          h(ChatRow, {
            key,
            message: message as ChatViewMessage,
            index,
            noteOf,
            followUps:
              index === messages.value.length - 1 && offered.value?.length ? offered.value : undefined,
            actions,
            extensions: props.extensions,
            markdownComponents: props.markdownComponents,
            tools: props.tools as Renderers["tools"],
            dynamic: props.dynamic,
            data: props.data as Renderers["data"],
            group: props.group,
            changes: changes(),
            copy: copy(),
            since: index === newSince(),
            later: later(message as ChatViewMessage, index),
            actionsVisibility: props.actionsVisibility,
            speech: speech.value,
            downloadChat,
            onFeedback: props.onFeedback,
            messageActions: slots["message-actions"],
            messageFooter: slots["message-footer"],
            usage: usage(),
          }),
        ),
        empty
          ? h(ConversationEmpty, null, () => [
              emptyPart(ConversationEmptyTitle, title, emptyTitle),
              emptyPart(ConversationEmptyDescription, description, props.emptyDescription),
              starters ? startersRow(starters, actions) : null,
            ])
          : null,
        h(ConversationSkeleton),
        h(ConversationLoading),
        h(ConversationError),
      ];
    };
    const frame = () => [
      slots.header ? h("div", { "data-chat-header": "" }, { default: slots.header }) : null,
      h(SearchBar),
      h(ConversationViewport, null, {
        $stable: noSlots(slots),
        default: () => h(ConversationContent, null, { $stable: noSlots(slots), default: content }),
      }),
      h(ConversationJump),
      finder() || props.turnMarks?.length || minimap() ? h(ConversationMarks) : null,
      status(),
    ];
    return () =>
      h(
        Conversation,
        {
          "data-kind-chat": "",
          ...attrs,
          messageCount: count.value,
          virtualize,
          rowKey,
          estimateRow,
          // Listed by name, so a bare `anchor-turns` attribute is `""`.
          ...(props.anchorTurns !== false && { turnStart }),
          minimapTurnStart: minimapTurnStart.value,
          turnPreview: props.turnPreview ?? defaultTurnPreview,
          turnMarks: props.turnMarks,
          minimap: minimap(),
          activity: props.announceActivity
            ? {
                thread: toValue(props.chat.id),
                status: activityStatus.value,
              }
            : undefined,
          newSince: newSince(),
          controller,
          ...(finder() && { marks: marks.value }),
          ...(props.positionKey !== false && {
            positionKey: (props.positionKey as string | undefined) || toValue(props.chat.id),
            positions,
          }),
        },
        withSlots(slots, OWN_SLOTS, frame),
      );
  },
  {
    name: "ChatConversation",
    inheritAttrs: false,
    props: [
      "chat",
      "virtualize",
      "search",
      "positionKey",
      "anchorTurns",
      "turnPreview",
      "minimap",
      "rewind",
      "announceActivity",
      "turnMarks",
      "lastSeenAt",
      "lastSeenId",
      "extensions",
      "markdownComponents",
      "tools",
      "dynamic",
      "data",
      "approvals",
      "group",
      "branches",
      "changes",
      "copy",
      "actionsVisibility",
      "readAloud",
      "onFeedback",
      "usage",
      "connection",
      "emptyTitle",
      "emptyDescription",
      "starters",
      "followUps",
    ],
    slots: Object as SlotsType<ChatConversationSlots>,
  },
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
  tools?: ToolRenderers<UI, VNodeChild> | undefined;
  /** How each dynamic tool shows, by name, like a coding agent's `fileChange`. */
  dynamic?: DynamicToolRenderers<VNodeChild> | undefined;
  /** How each `data-*` part shows, by name without `data-`. Data parts without one render nothing. */
  data?: DataRenderers<UI, VNodeChild> | undefined;
  /** Folds the turn's work into one Step Group, from the message's `summary`. On unless `false`. */
  group?: ChatGroup | undefined;
}

type ToolStep = Extract<Extract<ChatViewPart, { type: "step" }>["step"], { kind: "tool" }>;

function chatTool(step: ToolStep, actions: ChatActions, renderers: Renderers): VNodeChild {
  const renderer: ToolRenderer<UIMessage, string, VNodeChild> | undefined = rendererFor(renderers, step.call);
  const { call, error, alwaysScope: scope } = step;
  const approval = call.approval;
  const decide = {
    onApprove: (decision: { reason?: string }) => approval && actions.approve(approval, decision),
    onDeny: (decision: { reason?: string }) => approval && actions.deny(approval, decision),
    onAlwaysAllow: scope
      ? (decision: { reason?: string }) => approval && actions.alwaysAllow(approval, decision)
      : undefined,
    alwaysTarget: call.name,
    alwaysScope: scope,
    risk: renderer?.risk,
    riskText: renderer?.riskText,
  };
  const retry = renderer?.retry;
  const onRetry = retry && (() => retry(toolRendererProps(step, actions)));
  const shown = toolDisplay(renderer, step, actions);
  const trigger = () => h(ToolTrigger, null, () => [h(ToolIcon), h(ToolTitle), h(ToolMeta)]);
  switch (shown.kind) {
    case "render":
      return renderer?.render?.(toolRendererProps(step, actions));
    case "terminal":
      return h(Terminal, { ...shown.terminal, approval, ...decide });
    case "plan":
      return h(Plan, { ...shown.plan });
    case "subagent":
      return h(Subagent, shown.subagent, () =>
        shown.parts.length > 0 ? chatParts(shown.parts, actions, renderers) : null,
      );
    case "question":
      return h(Question, { ...shown.question });
    case "row": {
      const { detail } = shown;
      return h(Tool, { call, error }, () => [
        trigger(),
        detail
          ? h(ToolContent, null, () =>
              h(Markdown, {
                source: detail,
                extensions: renderers.extensions,
                components: renderers.markdownComponents,
              }),
            )
          : null,
      ]);
    }
  }
  const { output } = renderer ?? {};
  const { files } = shown;
  if (!files && !output) return h(Tool, { call: shown.call ?? call, error, onRetry, ...decide });
  return h(Tool, { call, error, onRetry, ...decide }, () => [
    trigger(),
    h(ToolContent, null, () => [
      files ? h(Diff, { files }) : h(ToolInput),
      output && call.output !== undefined
        ? h(ToolOutput, null, () => output(toolRendererProps(step, actions)))
        : files
          ? null
          : h(ToolOutput),
      h(ToolError),
      h(ToolRetry),
    ]),
    h(ToolApproval),
  ]);
}

const ChatPart = defineComponent({
  name: "ChatPart",
  props: {
    part: { type: Object as PropType<ChatViewPart>, required: true },
    actions: { type: Object as PropType<ChatActions>, required: true },
    extensions: { type: Array as PropType<Renderers["extensions"]>, default: undefined },
    markdownComponents: { type: Object as PropType<MarkdownComponents>, default: undefined },
    tools: { type: Object as PropType<Renderers["tools"]>, default: undefined },
    dynamic: { type: Object as PropType<Renderers["dynamic"]>, default: undefined },
    data: { type: Object as PropType<Renderers["data"]>, default: undefined },
  },
  setup(props) {
    return (): VNodeChild => {
      const { part, actions } = props;
      if (part.type === "text")
        return h(Markdown, {
          "data-message-text": "",
          source: part.text,
          streaming: part.state === "streaming",
          extensions: props.extensions,
          components: props.markdownComponents,
        });
      if (part.type === "reasoning") {
        return h(Reasoning, {
          status: part.state === "streaming" ? "running" : "complete",
          text: part.text,
          extensions: props.extensions,
          components: props.markdownComponents,
        });
      }
      if (part.type === "data") {
        const render = props.data && Object.hasOwn(props.data, part.name) ? props.data[part.name] : undefined;
        return render?.({ id: part.id, data: part.data }) ?? null;
      }
      if (part.type === "step" && part.step.kind === "tool") {
        return chatTool(part.step, actions, {
          extensions: props.extensions,
          markdownComponents: props.markdownComponents,
          tools: props.tools,
          dynamic: props.dynamic,
          data: props.data,
        });
      }
      return null;
    };
  },
});

/**
 * One message's parts: text as Markdown, reasoning as Reasoning, each tool call through its renderer or as a Tool,
 * its files as Attachments before them and its sources as one Sources after them. Data parts render through `data`.
 */
export const ChatMessageParts = defineComponent(
  <UI extends UIMessage>(props: ChatMessagePartsProps<UI>) =>
    () => {
      // Props listed by name aren't cast, so a bare `group` attribute arrives as "".
      const group = (props.group as unknown) === "" ? true : props.group;
      return chatParts(
        props.message.parts as ChatViewPart[],
        props.actions,
        {
          extensions: props.extensions,
          markdownComponents: props.markdownComponents,
          tools: props.tools as Renderers["tools"],
          dynamic: props.dynamic,
          data: props.data as Renderers["data"],
        },
        group === false ? undefined : props.message.summary,
        group,
        streams(props.message),
        true,
      );
    },
  {
    name: "ChatMessageParts",
    props: ["message", "actions", "extensions", "markdownComponents", "tools", "dynamic", "data", "group"],
  },
);

const fileItems = (parts: ChatViewPart[]): AttachmentItem[] =>
  parts.flatMap((part) =>
    part.type === "file" ? [{ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url }] : [],
  );

function chatParts(
  parts: ChatViewPart[],
  actions: ChatActions,
  renderers: Renderers,
  summary?: TurnSummary,
  group?: ChatGroup,
  live?: boolean,
  artifacts?: boolean,
  withFiles = true,
): VNodeChild {
  const files = withFiles ? fileItems(parts) : [];
  const sources = parts.flatMap((part) => (part.type === "source" ? [part.source] : []));
  const { work, after } = summary ? workParts(parts, live) : { work: [], after: parts };
  const shown = (each: ChatViewPart[]) =>
    each.map((part) => h(ChatPart, { key: part.id, part, actions, ...renderers }));
  return h(Fragment, [
    files.length > 0 ? h(Attachments, { "aria-label": "Files", items: files }) : null,
    summary && work.length > 0
      ? h(
          StepGroup,
          {
            key: "work",
            status: summary.status,
            items: summary.items,
            kinds: summary.kinds,
            durationSeconds: summary.durationSeconds,
            ...chatGroup(group),
          },
          () => shown(work),
        )
      : null,
    ...shown(after),
    ...(artifacts
      ? artifactsOf(parts, renderers).map(({ step, renderer }) =>
          h("div", { key: `${step.call.toolCallId}-artifact`, "data-chat-artifact": "" }, [
            renderer.artifact?.(toolRendererProps(step, actions)),
          ]),
        )
      : []),
    sources.length > 0 ? h(Sources, { sources }) : null,
  ]);
}

export interface ChatComposerProps<UI extends UIMessage = UIMessage> {
  /** `useChat()`'s return, or the deprecated `Chat`. */
  chat: VueChat<UI>;
  /**
   * The chat was made with `experimental_queue: true`: sending while a turn runs queues the message, which shows in
   * a Queue docked in the composer with Send now, Edit and Remove.
   */
  queue?: boolean;
  /** Steers the running turn through your server: adds Steer, and Stop and send. */
  steer?: ChatSteer;
  /** The default prompt's placeholder. */
  placeholder?: string;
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
}

// Every chat's draft, by its id, while the tab is open.
const drafts = createSessionStorage("kind-chat-drafts");

// The docked Queue, which reads the queue itself, so a change updates it and not the composer.
const ChatQueue = defineComponent({
  name: "ChatQueue",
  props: {
    items: { type: Function as PropType<() => QueueItem[]>, required: true },
    actions: { type: Object as PropType<ChatActions>, required: true },
  },
  setup(props) {
    return () =>
      h(Queue, {
        label: "Queued messages",
        items: props.items(),
        onSend: props.actions.sendQueuedNow,
        onEdit: props.actions.editQueued,
        onRemove: props.actions.removeQueued,
      });
  },
});

const defaultComposer = (
  placeholder: string | undefined,
  queued: (() => QueueItem[]) | undefined,
  actions: ChatActions,
  slots: Readonly<ChatComposerSlots>,
  meter: { usage: ChatUsage; total: number } | undefined,
  pending: boolean,
) => [
  queued ? h(ChatQueue, { items: queued, actions }) : null,
  slots.above?.(),
  h(ComposerAttachments),
  h(ComposerInput, { "aria-label": "Prompt", placeholder }),
  h("div", { "data-chat-composer-controls": "" }, [
    h(ComposerAttach),
    slots.controls?.(),
    meter
      ? h(ContextMeter, {
          used: (meter.usage.context.input ?? 0) + (meter.usage.context.output ?? 0),
          total: meter.total,
          usage: meter.usage.thread,
          cost: meter.usage.cost,
          currency: meter.usage.currency,
        })
      : null,
  ]),
  pending
    ? h(Status, { status: "pending", label: "Applies to your next message", "data-chat-settings-note": "" })
    : null,
  h(ComposerSubmit),
  h(ComposerStop),
  h(ComposerSendMenu),
];

type ChatComposerSlots = {
  /** Replaces the default queue, attachments, prompt, Attach, Send and Stop. */
  default?: () => VNodeChild;
  /** Shown above the prompt, beside the defaults, like a Context Bar. A Context Bar without chips takes no room. */
  above?: () => VNodeChild;
  /** Shown after Attach, beside the defaults, like a Model Control or an Approval Mode. */
  controls?: () => VNodeChild;
  render?: Slot;
};

/**
 * A Composer that sends to the chat and stops it. Without a default slot it has the queue, attachments, a prompt,
 * Attach, Send and Stop; the `above` and `controls` slots add to them and the default slot replaces them, as
 * Composer's does. ArrowUp brings back what the person sent, an unsent draft is kept per chat, and the prompt takes
 * focus as a chat opens and a paste made outside any field. Other attributes
 * and slots go to the Composer:
 * name it with `aria-label`. It updates only when `running`, `waiting` or the queue changes, not on every chunk. While
 * a turn waits on an approval or a tool's output, it queues, or without `queue` sends nothing until it's answered.
 */
export const ChatComposer = defineComponent(
  <UI extends UIMessage>(
    props: ChatComposerProps<UI>,
    { attrs, slots }: { attrs: Record<string, unknown>; slots: Readonly<ChatComposerSlots> },
  ) => {
    const current = () => props.chat;
    // A bare `queue` attribute arrives as `""`.
    const queue = () => props.queue === true || (props.queue as unknown) === "";
    const actions = chatActions(current, () => ({ queue: queue(), steer: props.steer }));
    // Read from the chat itself, so a chunk doesn't map the messages for the composer.
    const live = liveChat(current);
    const running = computed(() => isRunning(live.status));
    // While the turn waits on the person, Send queues, or without a queue nothing sends until they answer.
    const waiting = computed(() => chatViewFor(current()).waiting(live));
    const queued = computed(() => chatViewFor(current()).queued(live));
    const sends = computed(() =>
      composerSends(actions, { queue: queue(), steer: props.steer !== undefined, waiting: waiting.value }),
    );
    const history = computed(() =>
      props.history === false ? undefined : (props.history ?? chatViewFor(current()).history(live)),
    );
    const usage = computed(() => (props.contextSize ? chatViewFor(current()).usage(live) : undefined));
    // The settings aren't reactive: count their changes so `pending` reads them again.
    const changes = shallowRef(0);
    watch(
      () => props.settings,
      (settings, _, onCleanup) => {
        if (settings) onCleanup(settings.subscribe(() => changes.value++));
      },
      { immediate: true },
    );
    const pending = computed(() => (changes.value, props.settings?.pending(live) ?? false));
    const parts = () =>
      slots.default?.() ??
      defaultComposer(
        props.placeholder,
        queue() ? () => queued.value : undefined,
        actions,
        slots,
        usage.value && props.contextSize ? { usage: usage.value, total: props.contextSize } : undefined,
        pending.value,
      );
    return () =>
      h(
        Composer,
        {
          "data-kind-chat": "",
          draftStorage: drafts,
          focusOnOpen: true,
          focusOnPaste: true,
          ...attrs,
          history: history.value,
          draftKey: props.draftKey === false ? undefined : (props.draftKey ?? toValue(current().id)),
          running: running.value || waiting.value,
          onSubmit: actions.submit,
          onStop: waiting.value ? undefined : actions.stop,
          ...sends.value,
        },
        withSlots(slots, ["default", "above", "controls"], parts),
      );
  },
  {
    name: "ChatComposer",
    inheritAttrs: false,
    props: ["chat", "queue", "steer", "placeholder", "history", "draftKey", "contextSize", "settings"],
    slots: Object as SlotsType<ChatComposerSlots>,
  },
);

const unwrap = <UI extends UIMessage>(chat: VueChat<UI>): ChatRun<UI> => ({
  messages: toValue(chat.messages),
  status: toValue(chat.status),
  error: toValue(chat.error),
  sendMessage: chat.sendMessage,
  addToolApprovalResponse: (response) => chat.addToolApprovalResponse(response),
});

// Each chat's watcher lives as long as the chat, not the component that opened it.
function watchChat<UI extends UIMessage>(chat: VueChat<UI>, changed: () => void) {
  const scope = effectScope(true);
  scope.run(() =>
    watch(() => {
      const { messages, status, error } = unwrap(chat);
      return [status, error, messages.length, messages.at(-1)];
    }, changed),
  );
  return () => scope.stop();
}

/** What `useChatThreads` returns: the threads now, read reactively, and what to do with them. */
export type ChatThreadsResult<Chat> = Readonly<ChatThreadsState<Chat>> &
  Omit<Threads<Chat>, "get" | "subscribe" | "destroy">;

/**
 * Threads over your chat store, a chat per thread you open, so a run keeps going when the person switches. `chat`
 * makes a thread's chat with `useChat({ id, messages, transport })`, run in a scope of its own so it outlives the
 * component. Pass `chat` to `ChatConversation` and `ChatComposer`, and the result to `ChatThreads`. The options are read
 * once.
 */
export function useChatThreads<UI extends UIMessage, Chat extends VueChat<UI>>(
  options: ChatThreadsOptions<UI, Chat>,
): ChatThreadsResult<Chat> {
  const scope = effectScope(true);
  const threads = createChatThreads<UI, Chat>(
    { ...options, chat: (init) => scope.run(() => options.chat(init)) as Chat },
    watchChat,
    unwrap,
  );
  const state = shallowRef(threads.get());
  const off = threads.subscribe(() => {
    state.value = threads.get();
  });
  if (getCurrentScope()) onScopeDispose(off);
  const { open, create, rename, remove, search, refresh } = threads;
  const result = { open, create, rename, remove, search, refresh };
  for (const key of Object.keys(state.value))
    Object.defineProperty(result, key, {
      enumerable: true,
      get: () => state.value[key as keyof ChatThreadsState<Chat>],
    });
  return result as ChatThreadsResult<Chat>;
}

/**
 * A Thread List over `useChatThreads`: each row's run, New chat, and Rename and Delete when your store has them.
 * Other attributes and slots go to the Thread List: name it with `label`. Its selection and actions are the threads'.
 */
export const ChatThreads = defineComponent(
  (props: { threads: ChatThreadsResult<unknown> }, { attrs, slots }) => {
    return () => {
      const { threads } = props;
      const { rename, remove } = threads;
      return h(
        ThreadList,
        {
          ...attrs,
          threads: threads.threads,
          value: threads.value,
          status: threads.status,
          onSelect: (id: string) => void threads.open(id),
          onNew: () => threads.create(),
          onRename: rename && ((id: string, { title }: { title: string }) => rename(id, title)),
          onDelete: remove && ((id: string) => remove(id)),
          onLoadMore: ({ reason }: { reason: string }) => {
            if (reason === "retry-press") void threads.refresh();
          },
        },
        slots,
      );
    };
  },
  { name: "ChatThreads", inheritAttrs: false, props: ["threads"] },
);
