import type { DiffFile, Source } from "@kind-ui/agent-ui";
import {
  type ChatChanges,
  type ChatChangeTarget,
  type ChatFollowUps,
  type ChatGroup,
  type ChatLike,
  type ChatStarters,
  type ChatSteer,
  type ChatUsage,
  type ChatViewMessage,
  type ChatViewOptions,
  type ChatViewPart,
  createChatView,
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
import { harnessTools as harnessRenderers } from "@kind-ui/agent-ui/adapters/ai-sdk/harness";
import {
  artifactsOf,
  type ChatChangeDecisions,
  chatGroup,
  chatMarkdown,
  chatTurnPreview,
  composerSends,
  createMinimapTurnStart,
  createNewSince,
  createSearchMessages,
  decide as decideChange,
  EMPTY_TITLE,
  editNote,
  followUpsOf,
  messageText,
  type QuestionDisplay,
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
  type ChatThreads,
  type ChatThreadsOptions,
  createChatThreads,
} from "@kind-ui/agent-ui/adapters/ai-sdk/threads";
import {
  type AttachmentItem,
  type ConversationPosition,
  createConversationController,
  createSpeechSynthesis,
  downloadText,
  type FeedbackRating,
  type MarkdownExtension,
  type MessageActionsVisibility,
  type ShortcutOption,
  type SpeechOutput,
  searchText,
} from "@kind-ui/agent-ui/core";
import { createSessionStorage } from "@ui-sdk/core";
import { AbstractChat, type ChatInit, type ChatState, type ChatStatus, type UIMessage } from "ai";
import { defineAttachments, type KindAttachmentsElement } from "./attachments.js";
import {
  defineChangeReview,
  type KindChangeReviewElement,
  type KindChangeReviewEvents,
} from "./change-review.js";
import { defineCheckpoint, type KindCheckpointElement } from "./checkpoint.js";
import { defineComposer, type KindComposerElement } from "./composer.js";
import { defineConnectionStatus, type KindConnectionStatusElement } from "./connection-status.js";
import { defineContextMeter, type KindContextMeterElement } from "./context-meter.js";
import type { KindConversationElement } from "./conversation.js";
import { defineConversationSearch } from "./conversation-search.js";
import { defineDiff } from "./diff.js";
import { defineFeedback } from "./feedback.js";
import { defineInternalToolbar } from "./internal/toolbar.js";
import { defineMarkdown, type MarkdownComponents } from "./markdown.js";
import { defineMessage } from "./message.js";
import { definePlan } from "./plan.js";
import { defineQuestion, type KindQuestionEvents } from "./question.js";
import { defineQueue, type KindQueueElement } from "./queue.js";
import { defineReasoning } from "./reasoning.js";
import { defineSources } from "./sources.js";
import { defineStatus, type KindStatusElement } from "./status.js";
import { defineStepGroup } from "./step-group.js";
import { defineSubagent } from "./subagent.js";
import { defineSuggestion } from "./suggestion.js";
import { defineTerminal } from "./terminal.js";
import { defineThreadList, type KindThreadListElement } from "./thread-list.js";
import { defineTool, type KindToolEvents } from "./tool.js";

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
  ChatThreads,
  ChatThreadsOptions,
  ChatThreadsState,
  StoredThread,
} from "@kind-ui/agent-ui/adapters/ai-sdk/threads";

/**
 * Renderers for a coding agent's built-in tools, from the AI SDK's harnesses: spread them into `bindChat`'s options,
 * `{ ...harnessTools(), conversation }`.
 */
export const harnessTools = () => harnessRenderers<RenderedNode>();

/**
 * Types a renderer for each of the chat's tools, by name: `defineToolRenderers<ChatMessage>()({ read_file: … })`.
 * Each reads its tool's typed input and output, and a name the chat's tools don't have is a type error. `output` and
 * `render` return an element or a text node, made again on each change of the call.
 */
export const defineToolRenderers = <UI extends UIMessage>() => defineRenderers<UI, RenderedNode>();

/** What a renderer returns: one element or text node, which `bindChat` places and removes. */
export type RenderedNode = Element | Text;

/** An AI SDK chat that tells its listeners when its messages, status, error or queue change. */
export interface Chat<UI extends UIMessage = UIMessage> extends AbstractChat<UI> {
  /** Calls `listener` after every change. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
}

class SubscribableChat<UI extends UIMessage> extends AbstractChat<UI> implements Chat<UI> {
  readonly #listeners: Set<() => void>;

  constructor({ messages = [], ...init }: ChatInit<UI>) {
    const listeners = new Set<() => void>();
    const notify = () => {
      for (const listener of listeners) listener();
    };
    let list = messages;
    let status: ChatStatus = "ready";
    let error: Error | undefined;
    let queued: UI[] = [];
    // Each write keeps every other message's object, so the view maps only the one that changed.
    const state: ChatState<UI> = {
      get status() {
        return status;
      },
      set status(next) {
        status = next;
        notify();
      },
      get error() {
        return error;
      },
      set error(next) {
        error = next;
        notify();
      },
      get messages() {
        return list;
      },
      set messages(next) {
        list = next;
        notify();
      },
      get experimental_queuedMessages() {
        return queued;
      },
      set experimental_queuedMessages(next) {
        queued = next;
        notify();
      },
      pushMessage(message) {
        state.messages = [...list, structuredClone(message)];
      },
      popMessage() {
        state.messages = list.slice(0, -1);
      },
      replaceMessage(index, message) {
        state.messages = list.map((current, at) => (at === index ? structuredClone(message) : current));
      },
      snapshot: (thing) => structuredClone(thing),
    };
    super({ ...init, state });
    this.#listeners = listeners;
  }

  subscribe(listener: () => void) {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
}

/** Makes an AI SDK chat for Web Components, which `bindChat` follows through `subscribe`. Takes `ChatInit`. */
export function createChat<UI extends UIMessage = UIMessage>(init: ChatInit<UI> = {}): Chat<UI> {
  return new SubscribableChat(init);
}

export interface BindChatOptions<UI extends UIMessage = UIMessage>
  extends Omit<ChatViewOptions<UI>, "tools" | "dynamic" | "branches"> {
  /**
   * Markdown syntax beyond GitHub's for the messages' text, like `math()` from `@kind-ui/agent-ui/markdown/math`;
   * the search reads the messages with them too.
   */
  extensions?: MarkdownExtension[];
  /**
   * What renders links, images, inline code and code blocks in the messages' text, as Markdown's `components`. Keep
   * one object, made outside the component that passes it, so a new message renders no earlier one again.
   */
  markdownComponents?: MarkdownComponents;
  /** How each tool shows, by name, from `defineToolRenderers`. A tool without a renderer is a `kind-tool`. */
  tools?: ToolRenderers<UI, RenderedNode>;
  /** How each dynamic tool shows, by name, like a coding agent's `fileChange`: `harnessTools()` sets them. */
  dynamic?: DynamicToolRenderers<RenderedNode>;
  /** How each `data-*` part shows, by name without `data-`. Data parts without one render nothing. */
  data?: DataRenderers<UI, RenderedNode>;
  /** A `kind-conversation` holding a `kind-conversation-content`, where each message gets a row. */
  conversation: KindConversationElement;
  /**
   * A `kind-composer` that sends to the chat and stops it. With `queue`, its `kind-queue` shows the queue, and with
   * `queue` or `steer` its `kind-composer-send-menu` sends while a turn runs; each is added when it has none.
   */
  composer?: KindComposerElement;
  /**
   * The chat was made with `experimental_queue: true`: sending while a turn runs queues the message, which shows in
   * a Queue docked in the composer with Send now, Edit and Remove.
   */
  queue?: boolean;
  /** Steers the running turn through your server: adds Steer, and Stop and send to the composer. */
  steer?: ChatSteer;
  /**
   * What the composer's ArrowUp brings back, oldest first. Defaults to what the person sent in this chat; `false`
   * leaves the composer's own.
   */
  history?: readonly string[] | false;
  /**
   * Keeps the composer's unsent draft per chat in its `draftStorage`, which defaults to session storage. Defaults to
   * the chat's `id`; `false` leaves the composer's own.
   */
  draftKey?: string | false;
  /**
   * The model's context window, in tokens: pass the one your model control has chosen. With it, a
   * `kind-context-meter`, added when the composer has none, last in its `[data-chat-composer-controls]` or else after
   * its attach button, shows how full the window is once an answer's `metadata` has its usage, as `usageMetadata`
   * writes it, and lists the chat's tokens and cost in its details. It's hidden until then.
   */
  contextSize?: number;
  /**
   * The settings your controls change, from `createTurnSettings`. While the chat's turn runs, or waits on the person,
   * with settings other than the ones chosen since, a `kind-status` after the composer's controls says "Applies to
   * your next message".
   */
  settings?: Pick<TurnSettings<unknown>, "pending" | "subscribe">;
  /**
   * Folds each assistant turn's work, everything up to its last tool call, into one `kind-step-group` whose line
   * names it and how long it took. It folds a second after the turn finishes; the answer after the work stays out,
   * as does thinking while it streams. On unless `false`; an object sets Step Group's `minItems`, `maxClauses`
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
   * Find in the chat: `mod+f` opens a `kind-conversation-search`, added to the conversation, over every message's
   * text, rendered or not, and marks the messages that match beside the scrollbar in a `kind-conversation-marks` added
   * when it has none. A message is searched once it has settled. `false` leaves `mod+f` to the browser; an object sets
   * the `shortcut` and the `label`.
   * @default true
   */
  search?: boolean | ChatSearch;
  /**
   * Keeps the reader's place per chat on a `kind-conversation` written with `virtualize`: binding a chat again returns
   * to where the reader was, or to the end if they were there. Positions last as long as the tab. `false` always opens
   * at the end.
   * @default chat.id
   */
  positionKey?: string | false;
  /** Announces when the assistant starts, finishes, stops, or fails. */
  announceActivity?: boolean;
  /**
   * A message the person sends rises to the top of the view and the answer streams in below it, until it passes the
   * fold and is followed. `false` follows the end from the start, as a log does.
   * @default true
   */
  anchorTurns?: boolean;
  turnPreview?: KindConversationElement["turnPreview"];
  /**
   * A `kind-checkpoint` above each message the person sent: Restore asks first, stops a running turn, then takes the
   * chat back to before that message, through `actions.rewind`, and gives its text back to the composer to edit and
   * send again. With `branches`, what was rewound stays a branch once they do.
   * @default false
   */
  rewind?: boolean;
  /**
   * When the reader last saw this chat, as a date or the id of the last message they saw: a
   * `kind-conversation-new-since` reading "New since your last visit" shows before the first message after it, by
   * `metadata.createdAt` for a date. `lastSeenId` wins.
   */
  lastSeenAt?: Date | number | string;
  lastSeenId?: string;
  /**
   * Under each answer that changed files, once it has finished: a collapsible `kind-change-review`, "3 files changed
   * +12 −3" with Review, which opens the files under it. Its files are `turnChanges`', from the calls `tools` and
   * `dynamic` show as a Diff. On unless `false`; an object passes your own `files`, `onKeep` and `onUndo` to keep or
   * undo them, and `onReview` to open the review in your own panel.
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
  /** Called when a person rates an answer: adds a `kind-feedback` to each answer's actions. */
  onFeedback?: (messageId: string, rating: FeedbackRating) => void;
  /**
   * More actions for a settled message's toolbar, after the defaults: a `ui-toolbar-button` holding a `button`. Called
   * again only when the message changes.
   */
  messageActions?: (message: ChatViewMessage<UI>) => Node | undefined;
  /** Shown under a settled message, after its toolbar, like a citation list or a note. */
  messageFooter?: (message: ChatViewMessage<UI>) => Node | undefined;
  /**
   * Each answer's tokens and cost under it once it settles, like "12.3K tokens · $0.04", from the `metadata` that
   * `usageMetadata` writes. Off unless `harnessTools()` turns it on.
   */
  usage?: boolean;
  /**
   * The title of the `kind-conversation-empty` added when the conversation has none; `false` or `""` shows none.
   * @default "How can I help?"
   */
  emptyTitle?: string | false;
  /**
   * Prompts offered while there are no messages, in a `kind-suggestion` added to the empty state: a press sends one.
   * Strings, or `{ label, description, prompt }`.
   */
  starters?: ChatStarters;
  /**
   * Prompts offered under the last answer once it's done, as `starters` are: a function of that answer, or the name
   * of a `data-*` part, without `data-`, whose data holds them.
   */
  followUps?: ChatFollowUps<ChatViewMessage<UI>>;
}

// Every chat's draft, by its id, while the tab is open.
const drafts = createSessionStorage("kind-chat-drafts");

const template = (html: string) => {
  const made = document.createElement("template");
  made.innerHTML = html;
  return [...made.content.children];
};

const BRANCH = `<kind-message-branch hidden><kind-message-branch-previous><button></button></kind-message-branch-previous><kind-message-branch-label></kind-message-branch-label><kind-message-branch-next><button></button></kind-message-branch-next></kind-message-branch>`;
const EDITOR = `<kind-message-editor><textarea hidden></textarea></kind-message-editor>`;
const action = (slot: string, label: string) =>
  `<kind-message-${slot}><ui-toolbar-button><button aria-label="${label}"></button></ui-toolbar-button></kind-message-${slot}>`;
const COPY = action("copy", "Copy");
const EDIT = action("edit", "Edit");
const REGENERATE = action("regenerate", "Regenerate");
const READ_ALOUD = `<kind-message-read-aloud></kind-message-read-aloud>`;
const MORE = `<kind-message-more><kind-internal-menu><ui-menu><kind-message-more-trigger><ui-toolbar-button><ui-menu-trigger><button aria-label="More actions"></button></ui-menu-trigger></ui-toolbar-button></kind-message-more-trigger><kind-message-more-content><ui-menu-content side-offset="6" align="start" data-agent-hidden></ui-menu-content></kind-message-more-content></ui-menu></kind-internal-menu></kind-message-more>`;

/** What `bindChat` returns. */
export interface ChatBinding {
  /** Draws the chat as it is now. Call it on every change of a chat without `subscribe`. */
  update(): void;
  /** Stops following the chat, removes the rows it drew and gives the composer back, so another chat can bind. */
  destroy(): void;
}

// Where a list of parts is drawn: a message's content, or a subagent's.
type Parts = {
  content: HTMLElement;
  parts: Map<string, ChildNode>;
  outputs: Map<string, ChildNode>;
  // What each renderer's node was made from, so a chunk elsewhere in the message doesn't make it again.
  made: Map<string, string>;
  files?: AttachmentItem[];
  sources?: Source[];
  // A subagent's own parts, by its call.
  nested?: Map<string, Parts>;
};

type Row = Parts & {
  /** The message the row shows now: one of its versions. */
  id: string;
  /** A person's files, above their bubble. */
  attachments?: KindAttachmentsElement | undefined;
  attached?: AttachmentItem[] | undefined;
  /** The person's message's editor, while it's `revisable`. */
  editor?: Element | undefined;
  /** Its edit note, read as an edit starts, so a new message doesn't write to every row. */
  note: () => string | undefined;
  /** The settled message's actions, drawn for `actionsFor`. */
  toolbar?: Element | undefined;
  actionsFor?: string | undefined;
  /** The files the answer changed, once it has finished, and what was decided on them. */
  changes?: KindChangeReviewElement | undefined;
  turn?: DiffFile[] | undefined;
  decided?: ChatChangeDecisions | undefined;
  /** The version the review and its decisions are for. */
  changesFor?: string;
  /** The host's `messageActions` and `messageFooter`. */
  added?: ChildNode | undefined;
  footer?: ChildNode | undefined;
  /** The answer's tokens and cost, with `usage`. */
  spent?: Element | undefined;
  delivery: Element;
  /** The follow-ups under the last answer, once it's done. */
  followUps?: HTMLElementTagNameMap["kind-suggestion"] | undefined;
  offered?: ChatStarters | undefined;
  row: HTMLElementTagNameMap["kind-conversation-row"];
  /** The "New since your last visit" divider, with `lastSeenAt` or `lastSeenId`. */
  since?: Element;
  /** With `rewind`, the checkpoint above a person's message that takes the chat back to before it. */
  checkpoint?: KindCheckpointElement;
  message: HTMLElementTagNameMap["kind-message"];
  index?: number;
  drawn?: ChatViewMessage;
  /** Ends the listeners of the row's elements as it leaves. */
  listening: AbortController;
};

type ToolStep = Extract<Extract<ChatViewPart, { type: "step" }>["step"], { kind: "tool" }>;
type Renderer = ToolRenderer<UIMessage, string, RenderedNode>;

const TOOL_HEADER = `<kind-tool-trigger><button><kind-tool-icon></kind-tool-icon><kind-tool-title></kind-tool-title><kind-tool-meta></kind-tool-meta></button></kind-tool-trigger>`;

// A Tool whose input is a Diff, or whose output is the renderer's, with Tool's header, error and approval kept.
const customTool = (diff: boolean, output: boolean) =>
  `${TOOL_HEADER}<kind-tool-content>${diff ? "<kind-diff></kind-diff>" : "<kind-tool-input></kind-tool-input>"}${
    output || !diff ? "<kind-tool-output></kind-tool-output>" : ""
  }<kind-tool-error></kind-tool-error><kind-tool-retry><button></button></kind-tool-retry></kind-tool-content><kind-tool-approval></kind-tool-approval>`;

// What was last written to each element, so a chunk elsewhere doesn't hand an element new objects to render again.
const written = new WeakMap<Element, Map<string, string>>();

const write = (element: Element, props: Record<string, unknown>) => {
  const last = written.get(element) ?? new Map<string, string>();
  written.set(element, last);
  for (const [key, value] of Object.entries(props)) {
    const json = JSON.stringify(value) ?? "";
    if (last.get(key) === json) continue;
    last.set(key, json);
    (element as unknown as Record<string, unknown>)[key] = value;
  }
};

// The streaming message is mapped afresh on every chunk, so its files and sources are compared by content.
const same = <T>(a: readonly T[] | undefined, b: readonly T[], keys: readonly (keyof T)[]) =>
  a?.length === b.length && a.every((each, index) => keys.every((key) => each[key] === b[index]?.[key]));

const FILE_KEYS = ["id", "name", "mediaType", "url"] as const;

const fileItems = (parts: ChatViewPart[]): AttachmentItem[] =>
  parts.flatMap((part) =>
    part.type === "file" ? [{ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url }] : [],
  );

const filesElement = () => {
  const attachments = document.createElement("kind-attachments");
  attachments.ariaLabel = "Files";
  return attachments;
};

/**
 * Draws an AI SDK chat into a `kind-conversation` and wires a `kind-composer` to it: each message is a row with a
 * Message whose parts are Markdown, Reasoning, Tool, Sources and Attachments elements, and Send, Stop, Retry, Approve
 * and Deny reach the chat. A chat with `subscribe` (`createChat`'s) is followed; call `update()` for any other.
 */
/** Conversation Search's keys and name in `bindChat`. */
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

export function bindChat<UI extends UIMessage>(
  chat: ChatLike<UI> & { subscribe?(listener: () => void): () => void },
  {
    conversation,
    composer,
    extensions,
    markdownComponents,
    data,
    queue,
    steer,
    history,
    draftKey,
    contextSize,
    settings,
    group: group_,
    branches,
    changes: changes_ = true,
    copy = true,
    actionsVisibility,
    readAloud,
    onFeedback,
    messageActions,
    messageFooter,
    usage = false,
    emptyTitle = EMPTY_TITLE,
    starters,
    followUps,
    search = true,
    positionKey,
    announceActivity = false,
    anchorTurns = true,
    turnPreview,
    rewind = false,
    lastSeenAt,
    lastSeenId,
    ...options
  }: BindChatOptions<UI>,
): ChatBinding {
  defineQueue();
  definePlan();
  defineQuestion();
  defineSubagent();
  defineDiff();
  defineTerminal();
  defineMessage();
  defineMarkdown();
  defineReasoning();
  defineTool();
  defineStepGroup();
  defineSources();
  defineAttachments();
  defineComposer();
  if (contextSize) defineContextMeter();
  if (settings) defineStatus();
  defineInternalToolbar();
  if (onFeedback) defineFeedback();
  if (changes_ !== false) defineChangeReview();
  if (rewind) defineCheckpoint();
  const changes: ChatChanges | undefined =
    changes_ === false ? undefined : changes_ === true ? {} : (changes_ as ChatChanges);
  const versions = branchesOf(chat, branches ?? true);
  const speech = readAloud === true ? createSpeechSynthesis() : readAloud || undefined;
  const view = createChatView({ ...options, branches: versions } as ChatViewOptions<UI>);
  const renderers = {
    tools: options.tools as ToolRenderers<UIMessage, RenderedNode> | undefined,
    dynamic: options.dynamic,
  };
  const dataRenderers = data as DataRenderers<UIMessage, RenderedNode> | undefined;
  const own = <T>(record: Record<string, T> | undefined, name: string) =>
    record && Object.hasOwn(record, name) ? record[name] : undefined;
  const actions = view.actions(chat, { queue, steer });
  const content = conversation.querySelector("kind-conversation-content") as HTMLElement;
  const rows = new Map<string, Row>();
  const approvals = new WeakMap<Element, ToolStep>();
  const questions = new WeakMap<Element, QuestionDisplay>();
  const retries = new WeakMap<Element, () => unknown>();
  const controller = new AbortController();
  const { signal } = controller;
  // The row being drawn: its elements' listeners end with it, so the rows a virtualized conversation drops as the
  // reader scrolls leave nothing behind.
  let rowSignal = signal;
  // With `virtualize` on the `kind-conversation`, only the rows its virtualizer places are drawn.
  const virtualized = conversation.virtualize === true;
  let latest: readonly ChatViewMessage[] = [];
  // The reader's place in this chat comes back as the messages arrive, and is saved when the binding ends.
  const keepsPlace = virtualized && positionKey !== false;
  if (keepsPlace) {
    conversation.positions = positions;
    conversation.positionKey = positionKey ?? chat.id;
  }
  const turnStart = (index: number) => latest[index]?.role === "user";
  const preview = turnPreview ?? ((index: number) => chatTurnPreview(latest, index));
  const previousMinimapTurnStart = conversation.minimapTurnStart;
  const previousTurnPreview = conversation.turnPreview;
  const turnsOf = createMinimapTurnStart();
  let minimapTurnStart = turnsOf(latest);
  if (anchorTurns) conversation.turnStart = turnStart;
  conversation.minimapTurnStart = minimapTurnStart;
  conversation.turnPreview = preview;
  const seen = lastSeenAt !== undefined || lastSeenId !== undefined;
  let newSince: number | undefined;
  const newSinceOf = createNewSince();
  if (virtualized) {
    conversation.rowKey = (index) => {
      const message = latest[index];
      return message ? (message.branch?.key ?? message.id) : String(index);
    };
    conversation.estimateRow = (index) => rowEstimate(latest[index], group_ !== false);
  }
  // With a `connection`, the conversation's `kind-connection-status`, added when it has none, offering Retry once
  // it's offline. A host's own is given back as it was.
  let link: KindConnectionStatusElement | null = null;
  let hostLink: Pick<KindConnectionStatusElement, "state" | "resuming" | "canRetry"> | undefined;
  const { connection } = options;
  if (connection) {
    defineConnectionStatus();
    link = conversation.querySelector(":scope > kind-connection-status");
    if (link) hostLink = { state: link.state, resuming: link.resuming, canRetry: link.canRetry };
    else link = conversation.appendChild(document.createElement("kind-connection-status"));
    link.addEventListener("connectionretry", (event) => event.detail.waitUntil(connection.reconnect(chat)), {
      signal,
    });
  }

  const decide =
    (tool: Element, choice: "approve" | "deny" | "alwaysAllow") => (event: KindToolEvents["approve"]) => {
      const approval = approvals.get(tool)?.call.approval;
      if (approval) event.detail.waitUntil(actions[choice](approval, event.detail.value));
    };

  const answer =
    (question: Element, choice: "onSubmit" | "onSkip") => (event: KindQuestionEvents["questionsubmit"]) => {
      const run = questions.get(question)?.[choice];
      if (run) event.detail.waitUntil(run(event.detail.value));
    };

  const element = <Tag extends keyof HTMLElementTagNameMap>(
    entry: Parts,
    id: string,
    tag: Tag,
    create: () => HTMLElementTagNameMap[Tag] = () => document.createElement(tag),
  ) => {
    let found = entry.parts.get(id) as HTMLElementTagNameMap[Tag] | undefined;
    if (!found) {
      found = create();
      entry.parts.set(id, found);
    }
    return found;
  };

  const keepHeights = new WeakMap<Element, (height: number) => void>();
  const asking = <Tag extends "kind-tool" | "kind-terminal">(tag: Tag) => {
    const tool = document.createElement(tag);
    tool.canApprove = tool.canDeny = true;
    // Both fire Confirmation's events.
    const events = tool as HTMLElementTagNameMap["kind-tool"];
    events.addEventListener("approve", decide(tool, "approve"), { signal: rowSignal });
    events.addEventListener("deny", decide(tool, "deny"), { signal: rowSignal });
    events.addEventListener("alwaysallow", decide(tool, "alwaysAllow"), { signal: rowSignal });
    return tool;
  };

  const writeApproval = (
    tool: HTMLElementTagNameMap["kind-tool" | "kind-terminal"],
    step: ToolStep,
    renderer?: Renderer,
  ) => {
    approvals.set(tool, step);
    tool.canAlwaysAllow = Boolean(step.alwaysScope);
    tool.alwaysTarget = step.call.name;
    tool.alwaysScope = step.alwaysScope;
    tool.risk = renderer?.risk;
    tool.riskText = renderer?.riskText;
  };

  // The node a renderer makes for `key` from `source`, made again only when `source` changes.
  const rendered = (
    entry: Parts,
    key: string,
    source: unknown,
    make: () => RenderedNode | undefined,
    nodes = entry.parts,
  ) => {
    const previous = nodes.get(key);
    const from = JSON.stringify(source) ?? "";
    if (previous && entry.made.get(key) === from) return previous;
    entry.made.set(key, from);
    const node = make() as ChildNode | undefined;
    if (previous !== node) {
      previous?.remove();
      if (node) nodes.set(key, node);
      else nodes.delete(key);
    }
    return node;
  };

  const drawTool = (entry: Parts, step: ToolStep, order: ChildNode[]) => {
    const renderer: Renderer | undefined = rendererFor(renderers, step.call);
    const id = step.call.toolCallId;
    const shown = toolDisplay(renderer, step, actions);
    if (shown.kind === "render") {
      const node = rendered(entry, `${id}:render`, step, () =>
        renderer?.render?.(toolRendererProps(step, actions)),
      );
      if (node) order.push(node);
      return;
    }
    if (shown.kind === "terminal") {
      const { onOutputHeightChange, ...props } = shown.terminal;
      const terminal = element(entry, `${id}:terminal`, "kind-terminal", () => {
        const made = asking("kind-terminal");
        made.addEventListener("outputheightchange", (event) => keepHeights.get(made)?.(event.detail.value), {
          signal: rowSignal,
        });
        return made;
      });
      if (onOutputHeightChange) keepHeights.set(terminal, onOutputHeightChange);
      writeApproval(terminal, step, renderer);
      Object.assign(terminal, props);
      terminal.approval = step.call.approval;
      order.push(terminal);
      return;
    }
    if (shown.kind === "plan") {
      const plan = element(entry, `${id}:plan`, "kind-plan");
      write(plan, shown.plan);
      order.push(plan);
      return;
    }
    if (shown.kind === "subagent") {
      const subagent = element(entry, `${id}:subagent`, "kind-subagent", () => {
        const subagent = document.createElement("kind-subagent");
        subagent.append(document.createElement("kind-subagent-content"));
        return subagent;
      });
      write(subagent, shown.subagent);
      entry.nested ??= new Map();
      let nested = entry.nested.get(id);
      if (!nested) {
        const content = subagent.querySelector("kind-subagent-content") as HTMLElement;
        nested = { content, parts: new Map(), outputs: new Map(), made: new Map() };
        entry.nested.set(id, nested);
      }
      drawParts(nested, shown.parts);
      order.push(subagent);
      return;
    }
    if (shown.kind === "question") {
      const question = element(entry, `${id}:question`, "kind-question", () => {
        const question = document.createElement("kind-question");
        question.addEventListener("questionsubmit", answer(question, "onSubmit"), { signal: rowSignal });
        question.addEventListener("skip", answer(question, "onSkip"), { signal: rowSignal });
        return question;
      });
      questions.set(question, shown.question);
      write(question, {
        questions: shown.question.questions,
        submitted: shown.question.submitted,
        canSubmit: shown.question.onSubmit !== undefined,
        canSkip: shown.question.onSkip !== undefined,
      });
      order.push(question);
      return;
    }
    if (shown.kind === "row") {
      const { detail } = shown;
      const tool = element(entry, `${id}:row`, "kind-tool", () => {
        const tool = document.createElement("kind-tool");
        tool.innerHTML = TOOL_HEADER;
        return tool;
      });
      tool.call = step.call;
      tool.error = step.error;
      // The detail arrives with the output; the row keeps its element, and the focus on its trigger.
      let content = tool.querySelector("kind-tool-content");
      if (detail && !content) {
        content = document.createElement("kind-tool-content");
        const markdown = document.createElement("kind-markdown");
        if (extensions) markdown.extensions = extensions;
        if (markdownComponents) markdown.components = markdownComponents;
        content.append(markdown);
        tool.append(content);
      } else if (!detail) content?.remove();
      const markdown = content?.querySelector("kind-markdown");
      if (markdown && detail && markdown.source !== detail) markdown.source = detail;
      order.push(tool);
      return;
    }

    const custom = shown.files || shown.output ? shown : undefined;
    const tool = element(
      entry,
      `${id}:${custom ? `custom:${Boolean(custom.files)}` : "tool"}`,
      "kind-tool",
      () => {
        const tool = asking("kind-tool");
        if (custom) tool.innerHTML = customTool(Boolean(custom.files), custom.output);
        tool.addEventListener(
          "retry",
          (event) => {
            const run = retries.get(tool);
            if (run) event.detail.waitUntil(Promise.resolve(run()));
          },
          { signal: rowSignal },
        );
        return tool;
      },
    );
    writeApproval(tool, step, renderer);
    const retry = renderer?.retry;
    if (retry) retries.set(tool, () => retry(toolRendererProps(step, actions)));
    else retries.delete(tool);
    tool.canRetry = retry !== undefined;
    tool.call = shown.call ?? step.call;
    tool.error = step.error;
    if (custom?.files) {
      const diff = tool.querySelector("kind-diff");
      if (diff) diff.files = custom.files;
    }
    const output = custom?.output && tool.querySelector("kind-tool-output");
    if (output && step.call.output !== undefined) {
      const node = rendered(
        entry,
        id,
        step,
        () => {
          const made = renderer?.output?.(toolRendererProps(step, actions));
          // A Tool fills an output part without elements with its own, so text goes in a span.
          if (!made || made instanceof Element) return made;
          const span = document.createElement("span");
          span.append(made);
          return span;
        },
        entry.outputs,
      );
      if (node && output.firstChild !== node) output.replaceChildren(node);
    }
    order.push(tool);
  };

  const drawParts = (
    entry: Parts,
    parts: ChatViewPart[],
    {
      summary,
      live = false,
      files: withFiles = true,
      artifacts = false,
    }: { summary?: TurnSummary; live?: boolean; files?: boolean; artifacts?: boolean } = {},
  ) => {
    const order: ChildNode[] = [];
    const files = withFiles ? fileItems(parts) : [];
    const sources = parts.flatMap((part) => (part.type === "source" ? [part.source] : []));
    if (files.length > 0) {
      const attachments = element(entry, "files", "kind-attachments", filesElement) as KindAttachmentsElement;
      if (!same(entry.files, files, FILE_KEYS)) attachments.items = entry.files = files;
      order.push(attachments);
    }
    const { work } = summary ? workParts(parts, live) : { work: [] };
    const working = new Set(work);
    const folded: ChildNode[] = [];
    if (summary && work.length > 0) {
      const group = element(entry, "work", "kind-step-group", () => {
        const group = document.createElement("kind-step-group");
        group.append(document.createElement("kind-step-group-content"));
        group.firstElementChild?.append(document.createElement("kind-step-group-children"));
        return group;
      });
      write(group, {
        status: summary.status,
        items: summary.items,
        kinds: summary.kinds,
        durationSeconds: summary.durationSeconds,
        ...chatGroup(group_),
      });
      order.push(group);
    }
    for (const part of parts) {
      const order_ = working.has(part) ? folded : order;
      if (part.type === "text") {
        const markdown = element(entry, part.id, "kind-markdown");
        markdown.toggleAttribute("data-message-text", true);
        // Read as it connects, so it's set before the element goes in.
        if (extensions && markdown.extensions !== extensions) markdown.extensions = extensions;
        if (markdownComponents && markdown.components !== markdownComponents)
          markdown.components = markdownComponents;
        if (markdown.source !== part.text) markdown.source = part.text;
        markdown.streaming = part.state === "streaming";
        order_.push(markdown);
      } else if (part.type === "reasoning") {
        const reasoning = element(entry, part.id, "kind-reasoning");
        // Read as its Markdown connects, so it's set before the element goes in.
        if (extensions && reasoning.extensions !== extensions) reasoning.extensions = extensions;
        if (markdownComponents && reasoning.components !== markdownComponents)
          reasoning.components = markdownComponents;
        reasoning.status = part.state === "streaming" ? "running" : "complete";
        if (reasoning.text !== part.text) reasoning.text = part.text;
        order_.push(reasoning);
      } else if (part.type === "step" && part.step.kind === "tool") {
        drawTool(entry, part.step, order_);
      } else if (part.type === "data") {
        const render = own(dataRenderers, part.name);
        const node =
          render && rendered(entry, part.id, part.data, () => render({ id: part.id, data: part.data }));
        if (node) order_.push(node);
      }
    }
    if (artifacts) {
      for (const { step, renderer } of artifactsOf(parts, renderers)) {
        const node = rendered(entry, `${step.call.toolCallId}:artifact`, step, () => {
          const box = document.createElement("div");
          box.setAttribute("data-chat-artifact", "");
          const made = renderer.artifact?.(toolRendererProps(step, actions));
          if (made) box.append(made);
          return box;
        });
        if (node) order.push(node);
      }
    }
    if (sources.length > 0) {
      const list = element(entry, "sources", "kind-sources");
      if (!same(entry.sources, sources, ["id", "title", "url", "mediaType"]))
        list.sources = entry.sources = sources;
      order.push(list);
    }
    for (const [id, child] of entry.parts) {
      if (!order.includes(child) && !folded.includes(child)) {
        child.remove();
        entry.parts.delete(id);
        if (id.endsWith(":subagent")) entry.nested?.delete(id.slice(0, -":subagent".length));
      }
    }
    const place = (into: ParentNode, nodes: ChildNode[]) =>
      nodes.forEach((child, index) => {
        if (into.childNodes[index] !== child) into.insertBefore(child, into.childNodes[index] ?? null);
      });
    place(entry.content, order);
    const children = (entry.parts.get("work") as Element | undefined)?.querySelector(
      "kind-step-group-children",
    );
    if (children && folded.length > 0) place(children, folded);
  };

  // The editor while a person's message is `revisable`; the actions and the host's footer once the message settles,
  // so a streamed chunk draws none of them. The switcher joins once the message has versions, which never go away.
  const drawTools = (entry: Row, message: ChatViewMessage) => {
    const user = message.role === "user";
    const revisable = message.revisable === true;
    const settled = !streams(message);
    if (user && revisable && !entry.editor) {
      entry.editor = template(EDITOR)[0] as Element;
      entry.content.after(entry.editor);
    } else if (!(user && revisable) && entry.editor) {
      entry.editor.remove();
      entry.editor = undefined;
    }
    entry.message.canEdit = user && revisable;
    entry.message.canRegenerate = !user && revisable;

    const added = (settled ? messageActions?.(message as ChatViewMessage<UI>) : undefined) as
      | ChildNode
      | undefined;
    const feedback = settled && !user && onFeedback !== undefined;
    const shape = `${revisable}:${feedback}`;
    // More always has Download chat.
    if (!settled) {
      entry.toolbar?.remove();
      entry.toolbar = entry.actionsFor = entry.added = undefined;
    } else if (entry.actionsFor !== shape) {
      const toolbar = document.createElement("kind-message-toolbar");
      toolbar.innerHTML = `<kind-internal-toolbar><ui-toolbar aria-label="Message actions">${copy ? COPY : ""}${!user && speech ? READ_ALOUD : ""}${
        revisable ? (user ? EDIT : REGENERATE) : ""
      }${MORE}</ui-toolbar></kind-internal-toolbar>`;
      if (feedback) {
        const rating = document.createElement("kind-feedback");
        rating.label = "Rate this answer";
        rating.addEventListener("ratingchange", (event) => onFeedback?.(entry.id, event.detail.value), {
          signal: entry.listening.signal,
        });
        toolbar.append(rating);
      }
      entry.toolbar?.replaceWith(toolbar);
      entry.toolbar = toolbar;
      entry.actionsFor = shape;
      entry.added = undefined;
    }
    const { toolbar } = entry;
    if (toolbar && revisable && message.branch && !toolbar.querySelector(":scope > kind-message-branch"))
      toolbar.prepend(...template(BRANCH));
    if (entry.added !== added) {
      entry.added?.remove();
      entry.added = added;
      if (added) toolbar?.querySelector("ui-toolbar")?.append(added);
    }

    const footer = (settled ? messageFooter?.(message as ChatViewMessage<UI>) : undefined) as
      | ChildNode
      | undefined;
    if (entry.footer !== footer) {
      entry.footer?.remove();
      entry.footer = footer;
    }
    if (footer && footer.nextSibling !== entry.delivery) entry.delivery.before(footer);
    if (toolbar && toolbar.nextSibling !== (footer ?? entry.delivery))
      (footer ?? entry.delivery).before(toolbar);

    const spent = usage && settled && !user ? usageText(message.summary ?? {}) : undefined;
    if (!spent) {
      entry.spent?.remove();
      entry.spent = undefined;
      return;
    }
    if (!entry.spent) {
      entry.spent = document.createElement("p");
      entry.spent.setAttribute("data-chat-usage", "");
    }
    if (entry.spent.textContent !== spent) entry.spent.textContent = spent;
    const after = toolbar ?? footer ?? entry.delivery;
    if (entry.spent.nextSibling !== after) after.before(entry.spent);
  };

  // A person's files sit above their bubble, so they stay in view while it's edited, and go with the edit.
  const drawFiles = (entry: Row, message: ChatViewMessage) => {
    const files = message.role === "user" ? fileItems(message.parts as ChatViewPart[]) : [];
    if (files.length === 0) {
      entry.attachments?.remove();
      entry.attachments = entry.attached = undefined;
      return;
    }
    if (!entry.attachments) {
      entry.attachments = filesElement();
      entry.attachments.setAttribute("data-chat-files", "");
      entry.content.before(entry.attachments);
    }
    if (!same(entry.attached, files, FILE_KEYS)) entry.attachments.items = entry.attached = files;
  };

  // The files a finished answer changed, folded under its content: "3 files changed +12 −3" with Review.
  const drawChanges = (entry: Row, message: ChatViewMessage) => {
    // Another version of the answer, or a regenerated one, starts with no decisions, as the other layers' rows do.
    if (entry.changesFor !== message.id || streams(message)) {
      entry.changesFor = message.id;
      entry.decided = undefined;
      entry.changes?.remove();
      entry.changes = undefined;
    }
    entry.turn =
      changes && message.role !== "user" && !streams(message)
        ? (changes.files?.(message as ChatViewMessage<UI>) ?? turnChanges(message, renderers))
        : undefined;
    const files = entry.turn && withDecisions(entry.turn, entry.decided ?? {});
    if (!changes || !files?.length) {
      entry.changes?.remove();
      entry.changes = undefined;
      return;
    }
    if (!entry.changes) {
      const review = document.createElement("kind-change-review");
      review.setAttribute("data-chat-changes", "");
      review.collapsible = true;
      // The row keeps a decision once your call resolves, so Diff shows Kept or Undone without new files from you.
      const run =
        (handler: ChatChanges["onKeep"], decision: "kept" | "undone") =>
        (event: KindChangeReviewEvents["keep"]) => {
          const turn = entry.turn;
          const shown = entry.drawn;
          if (!handler || !turn || !shown) return;
          event.detail.waitUntil(
            (async () => {
              await handler(event.detail.value as ChatChangeTarget, shown);
              entry.decided = decideChange(entry.decided ?? {}, turn, event.detail.value, decision);
              if (entry.turn === turn) write(review, { files: withDecisions(turn, entry.decided) });
            })(),
          );
        };
      review.canKeep = !!changes.onKeep;
      review.canUndo = !!changes.onUndo;
      review.addEventListener("keep", run(changes.onKeep, "kept"), { signal: rowSignal });
      review.addEventListener("undo", run(changes.onUndo, "undone"), { signal: rowSignal });
      const { onReview } = changes;
      if (onReview)
        review.addEventListener(
          "expandedchange",
          (event) => {
            if (!event.detail.value) return;
            event.preventDefault();
            const shown = entry.drawn;
            if (entry.turn && shown) onReview(withDecisions(entry.turn, entry.decided ?? {}), shown);
          },
          { signal: rowSignal },
        );
      entry.changes = review;
    }
    write(entry.changes, { files });
    if (entry.content.nextSibling !== entry.changes) entry.content.after(entry.changes);
  };

  // Prompts a press sends: the starters while the chat is empty, or the follow-ups under the last answer.
  const prompts = (follow: boolean, offered: () => ChatStarters | undefined, on = signal) => {
    defineSuggestion();
    const suggestion = document.createElement("kind-suggestion");
    suggestion.setAttribute(follow ? "data-chat-follow-ups" : "data-chat-starters", "");
    suggestion.label = follow ? "Follow-ups" : "Starters";
    suggestion.layout = "wrap";
    suggestion.canPick = true;
    suggestion.addEventListener(
      "pick",
      (event) => {
        const from = offered();
        const text = from && starterPrompt(from, event.detail.value);
        if (text) void actions.submit({ text }).catch(() => {});
      },
      { signal: on },
    );
    return suggestion;
  };

  // With `rewind`, a person's message has a checkpoint above it.
  const drawCheckpoint = (entry: Row, message: ChatViewMessage, later: number | undefined) => {
    if (later === undefined) {
      entry.checkpoint?.remove();
      return;
    }
    if (!entry.checkpoint) {
      const checkpoint = document.createElement("kind-checkpoint");
      checkpoint.setAttribute("data-chat-checkpoint", "");
      checkpoint.scopes = ["conversation"];
      checkpoint.canRestore = true;
      checkpoint.addEventListener("restore", (event) => event.detail.waitUntil(actions.rewind(entry.id)), {
        signal: entry.listening.signal,
      });
      entry.checkpoint = checkpoint;
    }
    if (!entry.checkpoint.isConnected) entry.row.insertBefore(entry.checkpoint, entry.message);
    // A streamed chunk draws every row, so the checkpoint writes only once its count or message changed.
    if (entry.checkpoint.laterMessages === later && entry.drawn === message) return;
    write(entry.checkpoint, { laterMessages: later, restoreText: messageText(message) });
  };

  const drawFollowUps = (entry: Row, offered: ChatStarters | undefined) => {
    if (!offered) {
      entry.followUps?.remove();
      entry.followUps = entry.offered = undefined;
      return;
    }
    if (!entry.followUps) {
      entry.followUps = prompts(true, () => entry.offered, entry.listening.signal);
      entry.row.append(entry.followUps);
    }
    if (entry.offered !== offered) {
      entry.offered = offered;
      entry.followUps.suggestions = starterItems(offered);
    }
  };

  // A `kind-conversation-empty` when the host wrote none, and the starters in it.
  const drawEmpty = () => {
    let empty = content.querySelector(":scope > kind-conversation-empty");
    if (!empty && ((emptyTitle !== false && emptyTitle !== "") || starters?.length)) {
      empty = document.createElement("kind-conversation-empty");
      if (emptyTitle) {
        const title = document.createElement("kind-conversation-empty-title");
        title.textContent = emptyTitle;
        empty.append(title);
      }
      content.append(empty);
      added.push(empty);
    }
    if (!empty || !starters?.length || empty.querySelector(":scope > kind-suggestion")) return;
    const suggestion = prompts(false, () => starters);
    suggestion.suggestions = starterItems(starters);
    empty.append(suggestion);
    added.push(suggestion);
  };

  let count: number | undefined;
  let shown: ChatViewMessage[] = [];
  let wasRunning: boolean | undefined;
  let wasWaiting = false;
  let destroyed = false;
  let activityStatus: NonNullable<KindConversationElement["activity"]>["status"] | undefined;
  const update = () => {
    if (destroyed) return;
    const { messages, running, queued, activityStatus: status, connection: stream } = view.read(chat);
    if (announceActivity) {
      if (status !== activityStatus) {
        activityStatus = status;
        conversation.activity = { thread: chat.id, status };
      }
    }
    shown = messages;
    if (link && stream) {
      if (link.state !== stream.state) link.state = stream.state;
      if (link.resuming !== stream.resuming) link.resuming = stream.resuming;
      // Retry only once the transport has given up: while it reconnects, another try would race it.
      const offline = stream.state === "offline";
      if (link.canRetry !== offline) link.canRetry = offline;
    }
    if (dock && dock.items !== queued) dock.items = queued;
    if (latest !== messages && conversation.minimapTurnStart === minimapTurnStart) {
      const next = turnsOf(messages);
      if (next !== minimapTurnStart) conversation.minimapTurnStart = minimapTurnStart = next;
    }
    latest = messages;
    if (seen) {
      const since = newSinceOf(messages, { id: lastSeenId, at: lastSeenAt });
      if (newSince !== since) conversation.newSince = newSince = since;
    }
    if (bar) {
      const found = searchMessages(messages);
      if (bar.messages !== found) bar.messages = found;
    }
    // The virtualizer places rows for the new count, so it's set first.
    if (virtualized && count !== messages.length) conversation.messageCount = count = messages.length;
    const inView = virtualized
      ? conversation.api.getRows().flatMap(({ index }) => (messages[index] ? [index] : []))
      : messages.map((_, index) => index);
    // A row is keyed by its message's versions, so switching keeps it, and its focus.
    const keyOf = (message: ChatViewMessage) => message.branch?.key ?? message.id;
    // Dropped rows leave first, so placing the rest never moves (and blurs) one.
    const keys = new Set(inView.map((index) => keyOf(messages[index] as ChatViewMessage)));
    for (const [key, { row, listening }] of rows) {
      if (!keys.has(key)) {
        row.remove();
        listening.abort();
        rows.delete(key);
      }
    }
    let previous: Element | null = earlier;
    for (const index of inView) {
      const message = messages[index] as ChatViewMessage;
      const key = keyOf(message);
      let entry = rows.get(key);
      if (!entry) {
        const row = document.createElement("kind-conversation-row");
        const element = document.createElement("kind-message");
        const body = document.createElement("kind-message-content");
        row.value = key;
        element.messageRole = message.role;
        element.ariaLabel = message.role === "user" ? "Your message" : "Assistant message";
        element.canRetry = true;
        element.canDownloadChat = true;
        if (actionsVisibility) element.actionsVisibility = actionsVisibility;
        if (speech && message.role !== "user") element.speech = speech;
        const delivery = document.createElement("kind-message-delivery");
        const listening = new AbortController();
        const made: Row = {
          id: message.id,
          row,
          message: element,
          content: body,
          parts: new Map(),
          outputs: new Map(),
          made: new Map(),
          delivery,
          listening,
          note: () => editNote(shown, made.id, versions !== undefined),
        };
        const own = { signal: listening.signal };
        // Each reads the row's message as it is now, since a row shows each of its message's versions.
        element.addEventListener("retry", (event) => event.detail.waitUntil(actions.retry(made.id)), own);
        element.addEventListener("resend", (event) => event.detail.waitUntil(actions.resend(made.id)), own);
        element.addEventListener(
          "branchchange",
          (event) => actions.switchBranch(made.id, event.detail.value),
          own,
        );
        element.addEventListener(
          "edit",
          (event) => void actions.edit(made.id, event.detail.value).catch(() => {}),
          own,
        );
        element.addEventListener("regenerate", () => void actions.regenerate(made.id).catch(() => {}), own);
        element.addEventListener(
          "downloadchat",
          () => downloadText(chatMarkdown(shown), "chat.md", "text/markdown"),
          own,
        );
        element.append(body, delivery, document.createElement("kind-message-outcome"));
        if (seen) {
          made.since = document.createElement("kind-conversation-new-since");
          made.since.textContent = "New since your last visit";
          row.append(made.since);
        }
        row.append(element);
        entry = made;
        rows.set(key, entry);
      }
      entry.id = message.id;
      // Read nothing back from the elements, so a chunk re-reads only the last row's parts.
      if (entry.index !== index) {
        entry.row.index = entry.index = index;
        entry.since?.setAttribute("index", String(index));
      }
      const at: Element | null = previous ? previous.nextElementSibling : content.firstElementChild;
      if (at !== entry.row) content.insertBefore(entry.row, at);
      previous = entry.row;
      write(entry.message, {
        editNote: message.role === "user" && message.revisable ? entry.note : undefined,
      });
      if (rewind)
        drawCheckpoint(
          entry,
          message,
          message.role === "user" && message.revisable ? Math.max(0, messages.length - 1 - index) : undefined,
        );
      // Earlier messages keep their objects, so a streamed chunk draws only the last row.
      if (entry.drawn === message) continue;
      entry.drawn = message;
      entry.message.status = message.status;
      entry.message.error = message.error?.message;
      entry.message.delivery = message.delivery;
      entry.message.canResend = message.delivery === "not-sent";
      const markdown = messageText(message);
      write(entry.message, {
        text: markdown === undefined || message.role === "user" ? markdown : searchText(markdown),
        markdown: markdown || undefined,
        branchIndex: message.branch?.index ?? 0,
        branchCount: message.branch?.count ?? 1,
        branchDisabled: message.branch?.disabled ?? false,
      });
      rowSignal = entry.listening.signal;
      drawTools(entry, message);
      drawChanges(entry, message);
      drawFiles(entry, message);
      drawParts(entry, message.parts as ChatViewPart[], {
        ...(group_ !== false && message.summary !== undefined && { summary: message.summary }),
        live: streams(message),
        files: message.role !== "user",
        artifacts: true,
      });
      rowSignal = signal;
    }
    const last = messages.at(-1);
    const offered =
      followUps &&
      !running &&
      // As the composer's Send: nothing is offered while the turn waits on the person, like for an approval.
      !view.waiting(chat) &&
      last?.role === "assistant" &&
      last.status === "complete"
        ? followUpsOf(last, followUps)
        : undefined;
    const lastRow = last && rows.get(keyOf(last));
    for (const entry of rows.values())
      drawFollowUps(entry, entry === lastRow && offered?.length ? offered : undefined);
    if (count !== messages.length) conversation.messageCount = count = messages.length;
    // While the turn waits on the person, Send queues, or without a queue nothing sends until they answer.
    const waiting = view.waiting(chat);
    if (composer && (wasRunning !== running || wasWaiting !== waiting)) {
      composer.running = running || waiting;
      if (waiting !== wasWaiting) {
        composer.canStop = !waiting;
        if (sends) {
          composer.canSteer = !waiting || !!queue;
          composer.steerModes = waiting ? ["queue"] : sends.steerModes;
        }
      }
      wasRunning = running;
      wasWaiting = waiting;
    }
    if (note) note.hidden = !settings?.pending(chat);
    const sent = view.history(chat);
    if (composer && history === undefined && composer.history !== sent) composer.history = sent;
    if (meter) {
      const usage = view.usage(chat);
      if (meter.hidden !== !usage) meter.hidden = !usage;
      if (usage && usage !== metered) {
        metered = usage;
        meter.total = contextSize ?? 0;
        meter.used = (usage.context.input ?? 0) + (usage.context.output ?? 0);
        meter.usage = usage.thread;
        meter.cost = usage.cost;
        meter.currency = usage.currency;
      }
    }
  };

  // What the binding changes on the host's elements, given back by `destroy()`.
  const given = composer && {
    canStop: composer.canStop,
    canSteer: composer.canSteer,
    steerModes: composer.steerModes,
    history: composer.history,
    draftKey: composer.draftKey,
    draftStorage: composer.draftStorage,
  };
  let hostQueue: Pick<KindQueueElement, "label" | "items" | "canSend" | "canEdit" | "canRemove"> | undefined;
  const sends = composerSends(actions, { queue, steer: steer !== undefined });
  let dock: KindQueueElement | null = null;
  // What the binding added to the host's elements, removed by `destroy()`.
  const added: Element[] = [];
  // Older messages' status, first in the content, when the conversation offers `loadearlier` and has none.
  let earlier = content.querySelector(":scope > kind-conversation-earlier");
  if (!earlier && conversation.canLoadEarlier) {
    earlier = document.createElement("kind-conversation-earlier");
    content.prepend(earlier);
    added.push(earlier);
  }

  // Beside the composer's own parts, in its file input's dropzone.
  const place = <Tag extends keyof HTMLElementTagNameMap>(tag: Tag, first: boolean) => {
    const found = composer?.querySelector(tag);
    if (found) return found;
    const made = document.createElement(tag);
    const parent = composer?.querySelector("ui-file-input-dropzone") ?? composer;
    if (first) parent?.prepend(made);
    else parent?.append(made);
    added.push(made);
    return made;
  };
  let meter: KindContextMeterElement | undefined;
  // The usage the meter shows, so an equal reading writes nothing.
  let metered: ChatUsage | undefined;
  let note: KindStatusElement | undefined;
  let hostMeter: Partial<KindContextMeterElement> | undefined;
  if (composer) {
    if (history) composer.history = history;
    if (draftKey !== false) {
      composer.draftStorage ??= drafts;
      composer.draftKey = draftKey ?? chat.id;
    }
    if (contextSize) {
      meter = composer.querySelector("kind-context-meter") ?? undefined;
      if (meter) {
        const { hidden, total, used, usage, cost, currency } = meter;
        hostMeter = { hidden, total, used, usage, cost, currency };
      } else {
        meter = document.createElement("kind-context-meter");
        meter.hidden = true;
        // Last among the controls beside Attach, as the other layers place it, else right after Attach.
        const controls = composer.querySelector("[data-chat-composer-controls]");
        if (controls) controls.append(meter);
        else composer.querySelector("ui-file-input-trigger")?.after(meter);
        added.push(meter);
      }
    }
    composer.canStop = true;
    composer.addEventListener(
      "composersubmit",
      (event) => event.detail.waitUntil(actions.submit(event.detail.value)),
      { signal },
    );
    composer.addEventListener("stop", () => void actions.stop(), { signal });
    if (sends) {
      place("kind-composer-send-menu", false);
      composer.canSteer = true;
      composer.steerModes = sends.steerModes;
      composer.addEventListener(
        "composersteer",
        (event) => event.detail.waitUntil(sends.onSteer(event.detail.value, event.detail)),
        { signal },
      );
    }
    if (queue) {
      dock = place("kind-queue", true);
      if (!added.includes(dock)) {
        const { label, items, canSend, canEdit, canRemove } = dock;
        hostQueue = { label, items, canSend, canEdit, canRemove };
      }
      dock.label ||= "Queued messages";
      dock.canSend = dock.canEdit = dock.canRemove = true;
      dock.addEventListener(
        "send",
        (event) => event.detail.waitUntil(actions.sendQueuedNow(event.detail.value)),
        {
          signal,
        },
      );
      dock.addEventListener(
        "edit",
        (event) => event.detail.waitUntil(actions.editQueued(event.detail.value)),
        {
          signal,
        },
      );
      dock.addEventListener("remove", (event) => void actions.removeQueued(event.detail.value), { signal });
    }
  }

  // In the actions row's free middle, as "Draft restored" is, so it moves nothing as it shows.
  if (composer && settings) {
    note = document.createElement("kind-status");
    Object.assign(note, { status: "pending", label: "Applies to your next message", hidden: true });
    note.setAttribute("data-chat-settings-note", "");
    const controls = composer.querySelector("[data-chat-composer-controls]");
    if (controls) controls.after(note);
    else (composer.querySelector("ui-file-input-dropzone") ?? composer).append(note);
    added.push(note);
  }

  // Find: a `kind-conversation-search` over the chat's messages, sharing the conversation's controller, and the marks
  // beside the scrollbar.
  let bar: HTMLElementTagNameMap["kind-conversation-search"] | undefined;
  const searchMessages = createSearchMessages();
  let ownController = false;
  if (search !== false) {
    defineConversationSearch();
    if (!conversation.controller) {
      conversation.controller = createConversationController();
      ownController = true;
    }
    bar = document.createElement("kind-conversation-search");
    bar.shortcut = (typeof search === "object" ? search.shortcut : undefined) ?? "mod+f";
    if (typeof search === "object" && search.label) bar.label = search.label;
    if (extensions) bar.extensions = extensions;
    bar.conversation = conversation.controller;
    bar.addEventListener("markschange", (event) => (conversation.marks = event.detail.value), { signal });
    conversation.prepend(bar);
    added.push(bar);
  }
  if (
    (bar || conversation.turnMarks?.length || conversation.minimap) &&
    !conversation.querySelector(":scope > kind-conversation-marks")
  ) {
    const marks = document.createElement("kind-conversation-marks");
    conversation.append(marks);
    added.push(marks);
  }

  // Many writes land per chunk (the message, then the status); draw once after them.
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      update();
    });
  };
  // The composer's root part is its form.
  const chatRoots = [conversation, composer, composer?.querySelector(":scope > form")].filter(
    (root): root is Element => root != null,
  );
  for (const root of chatRoots) root.setAttribute("data-kind-chat", "");
  drawEmpty();
  const unsubscribe = chat.subscribe?.(schedule);
  if (virtualized) conversation.addEventListener("rowschange", schedule, { signal });
  const unwatch = view.subscribe(schedule);
  const unfollow = settings?.subscribe(schedule);
  update();

  return {
    update,
    destroy() {
      destroyed = true;
      unsubscribe?.();
      unwatch();
      unfollow?.();
      // The reader's place is saved under the chat's key before its rows go.
      if (keepsPlace) conversation.positionKey = undefined;
      if (announceActivity) conversation.activity = undefined;
      for (const element of added) element.remove();
      if (bar) conversation.marks = [];
      if (ownController) conversation.controller = undefined;
      if (anchorTurns) conversation.turnStart = undefined;
      if (conversation.minimapTurnStart === minimapTurnStart)
        conversation.minimapTurnStart = previousMinimapTurnStart;
      if (conversation.turnPreview === preview) conversation.turnPreview = previousTurnPreview;
      if (seen) conversation.newSince = undefined;
      for (const root of chatRoots) root.removeAttribute("data-kind-chat");
      if (hostLink) Object.assign(link as KindConnectionStatusElement, hostLink);
      else link?.remove();
      if (dock && hostQueue) Object.assign(dock, hostQueue);
      if (meter && hostMeter) Object.assign(meter, hostMeter);
      controller.abort();
      for (const { row, listening } of rows.values()) {
        row.remove();
        listening.abort();
      }
      rows.clear();
      conversation.messageCount = 0;
      if (composer) {
        composer.running = false;
        Object.assign(composer, given);
      }
    },
  };
}

/**
 * Threads over your chat store, a chat per thread you open, so a run keeps going when the person switches. `chat`
 * makes a thread's `createChat({ id, messages, transport })`. Draw them with `bindThreads`.
 */
export function createThreads<UI extends UIMessage>(
  options: ChatThreadsOptions<UI, Chat<UI>>,
): ChatThreads<Chat<UI>> {
  return createChatThreads<UI, Chat<UI>>(options, (chat, changed) => chat.subscribe(changed));
}

export interface BindThreadsOptions<UI extends UIMessage = UIMessage>
  // A connection follows one chat's transport, so threads take none.
  extends Omit<BindChatOptions<UI>, "branches" | "connection"> {
  /** Keeps every version edit and regenerate replace, one set for each thread's chat. */
  branches?: boolean;
  /** A `kind-thread-list`, whose rows are the threads, with New chat, and Rename and Delete when your store has them. */
  list: KindThreadListElement;
}

/**
 * Draws `createThreads`' threads into a `kind-thread-list`, and the open thread's chat into the conversation and
 * composer, as `bindChat` does, binding the next chat when the person switches.
 */
export function bindThreads<UI extends UIMessage>(
  threads: ChatThreads<Chat<UI>>,
  { list, ...options }: BindThreadsOptions<UI>,
): { destroy(): void } {
  defineThreadList();
  const { conversation, composer } = options;
  // What the binding changes on the host's elements, given back by `destroy()`.
  const given = {
    list: {
      threads: list.threads,
      value: list.value,
      status: list.status,
      canSelect: list.canSelect,
      canNew: list.canNew,
      canRename: list.canRename,
      canDelete: list.canDelete,
      canLoadMore: list.canLoadMore,
    },
    conversation: { status: conversation.status, error: conversation.error, canRetry: conversation.canRetry },
    composer: composer && { disabled: composer.disabled },
  };
  const controller = new AbortController();
  const { signal } = controller;
  list.addEventListener("threadselect", (event) => void threads.open(event.detail.value), { signal });
  list.addEventListener("threadnew", () => threads.create(), { signal });
  list.addEventListener(
    "threadrename",
    (event) =>
      event.detail.waitUntil(threads.rename?.(event.detail.value, event.detail.title) ?? Promise.resolve()),
    { signal },
  );
  list.addEventListener(
    "threaddelete",
    (event) => event.detail.waitUntil(threads.remove?.(event.detail.value) ?? Promise.resolve()),
    { signal },
  );
  list.addEventListener(
    "loadmore",
    (event) => {
      if (event.detail.reason === "retry-press") void threads.refresh();
    },
    { signal },
  );
  conversation.addEventListener(
    "retry",
    (event) => {
      if (event.target === conversation) event.detail.waitUntil(threads.open(threads.get().value));
    },
    { signal },
  );
  let bound: { chat: Chat<UI>; binding: ChatBinding } | undefined;
  const draw = () => {
    const state = threads.get();
    Object.assign(list, {
      threads: state.threads,
      value: state.value,
      status: state.status,
      canSelect: true,
      canNew: true,
      canRename: threads.rename !== undefined,
      canDelete: threads.remove !== undefined,
      canLoadMore: true,
    });
    // While a thread loads, or after it failed to, the chat shown is the one before, so nothing is sent to it.
    Object.assign(conversation, {
      status: state.loading ? "loading" : state.error ? "error" : "ready",
      error: state.error?.message,
      canRetry: state.error !== undefined,
    });
    if (composer) composer.disabled = state.loading || state.error !== undefined;
    if (bound?.chat === state.chat) return;
    bound?.binding.destroy();
    bound = { chat: state.chat, binding: bindChat(state.chat, options) };
  };
  const off = threads.subscribe(draw);
  draw();
  return {
    destroy() {
      off();
      controller.abort();
      bound?.binding.destroy();
      Object.assign(list, given.list);
      Object.assign(conversation, given.conversation);
      if (composer && given.composer) Object.assign(composer, given.composer);
    },
  };
}
