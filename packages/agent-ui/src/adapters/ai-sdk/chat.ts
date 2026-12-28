// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { ChatStatus, FileUIPart, UIMessage } from "ai";
import type { Approval, Message, Part, QueueItem, TokenUsage, ToolCall } from "../../types/index.js";
import { toApprovalResponse } from "./approval.js";
import type { Branch, ChatBranches } from "./branches.js";
import type { ChatConnection, ChatConnectionState } from "./connection.js";
import { fromUIMessagePart, type ToolTitles, type UIPart } from "./parts.js";
import { type ApprovalRules, alwaysReason, alwaysScopeOf } from "./rules.js";
import { messageStatus } from "./status.js";
import {
  createdAt,
  type SummarizeOptions,
  stepStarts,
  streams,
  summarize,
  type ToolSummary,
  type TurnSummary,
  threadUsage,
  usageOf,
} from "./summary.js";
import type { ChatViewMessage, ToolHeadingProps, ToolName } from "./types.js";

/**
 * What every framework's AI SDK chat has: React's and Vue's `useChat()` return, Svelte's and Angular's `Chat`, or
 * any `AbstractChat`.
 */
export interface ChatLike<UI extends UIMessage = UIMessage> {
  readonly id: string;
  readonly messages: readonly UI[];
  readonly status: ChatStatus;
  readonly error: Error | undefined;
  /** With `messageId`, edits that user message in place and drops the messages after it. */
  sendMessage(message?: { text: string; files?: FileList | FileUIPart[]; messageId?: string }): Promise<void>;
  regenerate(options?: { messageId?: string }): Promise<void>;
  stop(): Promise<void>;
  /** Reconnects to the chat's active stream. Every AI SDK chat has it; `connection.reconnect` needs it. */
  resumeStream?(): Promise<void>;
  /** React's `useChat()` has it; without it, branches write the chat's `messages`, as on any `AbstractChat`. */
  setMessages?(messages: UI[]): void;
  /** Every AI SDK chat has it: switching versions clears an error the version shown before ended in. */
  clearError?(): void;
  addToolApprovalResponse(response: {
    id: string;
    approved: boolean;
    reason?: string;
  }): void | PromiseLike<void>;
  /** Answers a client tool, one without `execute`. Every AI SDK chat has it; `actions.answer` needs it. */
  addToolOutput?:
    | {
        addToolOutput(output: {
          tool: string;
          toolCallId: string;
          state?: "output-available" | "output-error";
          output?: unknown;
          errorText?: string;
        }): void | PromiseLike<void>;
      }["addToolOutput"]
    | undefined;
  /** The messages waiting to be sent, with `experimental_queue: true`. In AI SDK 7.1 and later. */
  readonly experimental_queuedMessages?: readonly UI[] | undefined;
  /** Removes a queued message so it isn't sent. */
  experimental_removeQueuedMessage?(id: string): void;
  /** Stops the turn and sends the queued message next. */
  experimental_sendQueuedMessageNow?(id: string): Promise<void>;
}

/**
 * Sends `text` into the running turn through your server, which hands it to the run with `id`: the steering object's
 * `steer(text, { id })`, or `HarnessAgent`'s `experimental_steer`. Resolve once the server has it; reject to keep the
 * text in the composer. Resolve with the AI SDK's `SteeringOutcome`, or just `{ type }`, when the server knows
 * whether the run took it: `"delivered"` only once the model read it, not once a harness accepted it.
 */
export type ChatSteer = (text: string, options: { id: string }) => Promise<unknown>;

/** What the composer sends with: the chat's queue, and a way to steer. */
export interface ChatSendOptions {
  /**
   * The chat was made with `experimental_queue: true`. While a turn runs, sending queues, and `submit` settles once
   * the AI SDK has the message rather than when the turn ends.
   */
  queue?: boolean | undefined;
  /** Steers the running turn; without it there's no Steer or Stop and send. */
  steer?: ChatSteer | undefined;
}

/** How the chat view shows one tool. Each layer's renderers add keys of their own. */
export interface ToolView<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** The call in words, like "Read `sign-in.ts`", code in backticks. It wins over the part's `title`. */
  heading?: string | ((call: ToolHeadingProps<UI, Name>) => string);
  /** Leaves the call out of the messages, for internal tools. */
  hidden?: boolean;
  /**
   * Offers Always allow on the tool's approvals, with `approvals`. Set it only for tools the server lists in
   * `toolApprovalWithRules`'s `alwaysAllowable`, which decides. Ignored on a provider-executed call, like a coding
   * agent's built-in `bash`, whose approvals the server's `toolApproval` never sees.
   */
  always?: boolean;
  /**
   * How the tool's calls read in a turn's summary line, with `group`: "Read `auth.ts`, `db.ts` and ran 3 commands".
   * A tool without one counts among "N other steps".
   */
  summary?: Omit<ToolSummary, "target"> & {
    target?: (input: ToolHeadingProps<UI, Name>["input"]) => string | undefined;
  };
}

/** How the chat view shows each tool, by name. A name the chat's tools don't have is a type error. */
export type ToolViews<UI extends UIMessage = UIMessage> = { [Name in ToolName<UI>]?: ToolView<UI, Name> };

/** How the chat view shows dynamic tools, which aren't in the chat's tool types, like a coding agent's `fileChange`. */
export type DynamicToolViews = Record<string, ToolView<UIMessage, string> | undefined>;

/** How `createChatView` shows the chat. */
export interface ChatViewOptions<UI extends UIMessage = UIMessage> {
  /** How each tool shows, by name: its `heading`, `hidden` to leave it out, `always` to offer Always allow. */
  tools?: ToolViews<UI>;
  /** How each dynamic tool shows, by name, as `tools` does for typed ones. */
  dynamic?: DynamicToolViews;
  /** The person's Always allow rules and when requests expire, from `createApprovalRules`. */
  approvals?: ApprovalRules;
  /**
   * Keeps every version edit and regenerate replace, from `createChatBranches`, so `switchBranch` can show it again.
   * Each message with other versions gets a `branch`. Without it, or `false` as `harnessTools()` sets it, edit and
   * regenerate replace, and no versions are kept.
   */
  branches?: ChatBranches<UI> | false | undefined;
  /**
   * Follows a resumable or durable stream, from `createChatConnection`: `read` returns where it stands, Stop calls
   * your stop endpoint first, and a message whose stream dropped resumes on Retry rather than regenerating.
   */
  connection?: ChatConnection<UI> | undefined;
}

/** The chat as `read` maps it. */
export interface ChatViewState<UI extends UIMessage = UIMessage> {
  /** The chat's messages, mapped. Every message but the last keeps its object while it's unchanged. */
  messages: ChatViewMessage<UI>[];
  /** The chat's own status. */
  status: ChatStatus;
  /** The chat status for narration, including a stop before any assistant message arrived. */
  activityStatus: ChatStatus | "aborted";
  /** The chat is sending or streaming a turn, so Composer shows Stop. */
  running: boolean;
  /** The messages waiting in the AI SDK's queue, as Queue's items. Each keeps its object while its message does. */
  queued: QueueItem[];
  /** Where the stream stands, for Connection Status, with `connection`. */
  connection?: ChatConnectionState | undefined;
}

/** The chat's tokens and cost, from its answers' `metadata`, for Context Meter. */
export interface ChatUsage {
  /** The newest answer's last step: what the next call sends, so how full the context window is. */
  context: TokenUsage;
  /** Every answer's tokens, continuations after an approval included. */
  thread: TokenUsage;
  /** What the thread cost, once `usageMetadata` priced every answer. */
  cost?: number;
  currency: "USD";
}

/** What the composer sends: `ComposerDraft` fits. Attachments with an `error` aren't sent. */
export interface ChatDraft {
  text: string;
  attachments?: readonly { file: File; error?: string | undefined }[];
}

/** Deny's reason, from Confirmation's decision. */
export interface ChatDecision {
  reason?: string | undefined;
}

/** The handlers the components take, wired to one chat. */
export interface ChatActions {
  /**
   * Sends the draft. Settles when the turn ends, so the composer stays pending until then; with `queue`, it settles
   * as soon as the AI SDK has the message, which it queues while a turn runs.
   */
  submit(draft: ChatDraft): Promise<void>;
  /**
   * Stops the turn. Its message reads `aborted` ("Stopped") until the next send. With `connection`, its `stop` option
   * gets the partial answer first, and the stream isn't resumed until the next send.
   */
  stop(): Promise<void>;
  /**
   * Tries a failed message again: a turn that failed after an approval or a tool output continues, so the approval
   * stays on screen and nobody is asked again; any other failed message is regenerated. With `connection`, a turn
   * whose stream dropped resumes instead.
   */
  retry(messageId: string): Promise<void>;
  /** Approves the call. Settles once the chat has the answer, not when the follow-up turn ends. */
  approve(approval: Approval, decision?: ChatDecision): Promise<void>;
  /** Denies the call with `decision.reason`. Settles once the chat has the answer. */
  deny(approval: Approval, decision?: ChatDecision): Promise<void>;
  /**
   * Approves the call and, with `approvals`, records a rule so the server approves the tool's next calls. The rule's
   * reason ("Always allowed in this chat") replaces `decision.reason`, so the decision reads the same after a reload.
   */
  alwaysAllow(approval: Approval, decision?: ChatDecision): Promise<void>;
  /**
   * Gives a client tool, one without `execute`, its output through the chat's `addToolOutput`. Rejects unless the
   * call `toolCallId` waits for its output and the chat has `addToolOutput`. With `sendAutomaticallyWhen`, the turn
   * then goes on.
   */
  answer(toolCallId: string, output: unknown): Promise<void>;
  /** Fails a client tool with `errorText`, like a person declining it, through `addToolOutput`. Rejects as `answer`. */
  answerError(toolCallId: string, errorText: string): Promise<void>;
  /** Removes a queued message so it isn't sent, through `experimental_removeQueuedMessage`. */
  removeQueued(id: string): Promise<void>;
  /** Stops the turn and sends the queued message next, through `experimental_sendQueuedMessageNow`. Settles at once. */
  sendQueuedNow(id: string): Promise<void>;
  /**
   * Removes a queued message so the person can edit it and send it again, which puts it last: the AI SDK's queue
   * has no reorder. Queue then gives its text back to the composer. Rejects, keeping it, for a message with files.
   */
  editQueued(id: string): Promise<void>;
  /**
   * Sends the draft into the running turn through `steer`. It shows in the conversation, "Steering", from when
   * `steer` resolves until the run's `steering-message` part arrives, or, for a run that streams none, like a
   * `HarnessAgent`'s, its next model step starts; and "Not sent", with Retry, if the turn ends first or the server says
   * it wasn't delivered. Rejects, keeping the draft, when `steer` does or isn't passed.
   */
  steer(draft: ChatDraft): Promise<void>;
  /** Stops the turn and sends the draft as the next one. With `queue`, it goes before the queued messages. */
  stopAndSend(draft: ChatDraft): Promise<void>;
  /** Sends a steer that wasn't sent again as a message of its own. */
  resend(messageId: string): Promise<void>;
  /**
   * Replaces a user message's text, keeping its files, and runs the turn again through `sendMessage({ messageId })`.
   * A running turn stops first. With `branches`, the version before stays a branch.
   */
  edit(messageId: string, text: string): Promise<void>;
  /** Asks for another answer through `regenerate({ messageId })`. With `branches`, the answer before stays a branch. */
  regenerate(messageId: string): Promise<void>;
  /**
   * Shows another version of a message through the chat's `setMessages` (or `messages`), with the versions last shown
   * below it. Refused, returning `false`, while the chat runs, without `branches`, or for a version it doesn't have.
   */
  switchBranch(messageId: string, index: number): boolean;
  /**
   * Takes the chat back to before a person's message: it and every message after it leave, through the chat's
   * `setMessages` (or `messages`), and the promise gives its text back for the composer. A running turn stops first.
   * With `branches`, what was rewound stays a branch once the person sends again from there. Rejects for a message
   * that isn't the person's, or a chat whose messages can't be written.
   */
  rewind(messageId: string): Promise<string>;
}

/** What `createChatView` returns. */
export interface ChatView<UI extends UIMessage = UIMessage> {
  /** Maps the chat as it is now. Call it on every change: it maps only the last message again. */
  read(chat: ChatLike<UI>): ChatViewState<UI>;
  /** The chat's queued messages as Queue's items, without mapping its messages, for a composer. */
  queued(chat: ChatLike<UI>): QueueItem[];
  /**
   * Whether the chat's turn waits on the person, as `waitsOnPerson` says, unless the person stopped it: a stopped
   * call's part still reads as waiting for its output. Without mapping its messages, for a composer.
   */
  waiting(chat: ChatLike<UI>): boolean;
  /**
   * What the person sent, oldest first, for Composer's `history`. Kept while the person's messages are, so a chunk
   * returns the same array.
   */
  history(chat: ChatLike<UI>): readonly string[];
  /**
   * The chat's usage from its answers' `metadata`, as `usageMetadata` writes it, or `undefined` while no answer has
   * any. The same object while it's equal.
   */
  usage(chat: ChatLike<UI>): ChatUsage | undefined;
  /**
   * The handlers for `chat`, which send with `send`'s queue and steer. They read the chat when called, so they can
   * be made once per chat.
   */
  actions(chat: ChatLike<UI>, send?: ChatSendOptions): ChatActions;
  /**
   * Takes new options and keeps what the view remembers, like a stopped message. Options equal entry by entry to
   * the current ones map nothing again, and a function is read when it's called, so an inline `tools` object is
   * fine.
   */
  setOptions(options: ChatViewOptions<UI>): void;
  /**
   * Calls `listener` when what `read` returns changes without the chat changing, as when a steer is sent or wasn't
   * delivered. Returns a function that stops it.
   */
  subscribe(listener: () => void): () => void;
}

/**
 * Handlers that call `run()`'s when called, so a binding can make them once for a component's life and reach its
 * newest chat and options.
 */
export function liveActions(run: () => ChatActions): ChatActions {
  const forward =
    <Key extends keyof ChatActions>(key: Key) =>
    (...args: Parameters<ChatActions[Key]>) =>
      (run()[key] as (...args: Parameters<ChatActions[Key]>) => ReturnType<ChatActions[Key]>)(...args);
  return {
    submit: forward("submit"),
    stop: forward("stop"),
    retry: forward("retry"),
    approve: forward("approve"),
    deny: forward("deny"),
    alwaysAllow: forward("alwaysAllow"),
    answer: forward("answer"),
    answerError: forward("answerError"),
    removeQueued: forward("removeQueued"),
    sendQueuedNow: forward("sendQueuedNow"),
    editQueued: forward("editQueued"),
    steer: forward("steer"),
    stopAndSend: forward("stopAndSend"),
    resend: forward("resend"),
    edit: forward("edit"),
    regenerate: forward("regenerate"),
    switchBranch: forward("switchBranch"),
    rewind: forward("rewind"),
  };
}
/** What a Composer takes to send while a turn runs: Composer's `onSteer` and `steerModes`. */
export interface ComposerSends {
  onSteer(draft: ChatDraft, details: { mode: string }): Promise<void>;
  steerModes: readonly ("steer" | "queue")[];
}

const SEND_MODES = { both: ["steer", "queue"], steer: ["steer"], queue: ["queue"] } as const;

/**
 * Composer's options for sending while a turn runs, from what the host has: `queue` queues through the AI SDK and
 * `steer` steers, which Composer offers with Stop and send. `undefined` with neither, so Composer offers only Stop.
 * While the turn `waiting` on the person, only `queue` is offered: a paused run reads no steer.
 */
export function composerSends(
  actions: ChatActions,
  {
    queue,
    steer,
    waiting,
  }: { queue?: boolean | undefined; steer?: boolean | undefined; waiting?: boolean | undefined },
): ComposerSends | undefined {
  if (waiting)
    return queue ? { onSteer: (draft) => actions.submit(draft), steerModes: SEND_MODES.queue } : undefined;
  if (!queue && !steer) return undefined;
  return {
    onSteer: (draft, { mode }) =>
      mode === "steer"
        ? actions.steer(draft)
        : mode === "queue"
          ? actions.submit(draft)
          : actions.stopAndSend(draft),
    steerModes: SEND_MODES[queue ? (steer ? "both" : "queue") : "steer"],
  };
}

export const isRunning = (status: ChatStatus) => status === "submitted" || status === "streaming";

/** The reason the view denies an expired request with. */
const EXPIRED = "Expired";

type ToolPart = Extract<UIPart, { toolCallId: string }>;

/**
 * Whether the chat's turn waits on the person: its last answer asks for an approval, or for a client tool's output.
 * The chat reads `ready` then, but the turn isn't over: the AI SDK queues what's sent with `experimental_queue`, and a
 * harness can't take a new prompt until the turn is answered.
 */
export function waitsOnPerson(chat: Pick<ChatLike, "messages" | "status">): boolean {
  // A failed turn waits on nothing: Retry, or the next message, goes on from it.
  if (isRunning(chat.status) || chat.status === "error") return false;
  const last = chat.messages.at(-1);
  return (
    last?.role === "assistant" &&
    (last.parts as UIPart[]).some(
      (part) =>
        "toolCallId" in part &&
        (part.state === "approval-requested" ||
          (part.providerExecuted !== true &&
            (part.state === "input-streaming" || part.state === "input-available"))),
    )
  );
}

const toolName = (part: ToolPart) =>
  part.type === "dynamic-tool" ? (part as { toolName: string }).toolName : part.type.slice("tool-".length);

const providerExecuted = (message: UIMessage) =>
  new Set(
    (message.parts as UIPart[]).flatMap((part) =>
      "toolCallId" in part && part.providerExecuted === true ? [part.toolCallId] : [],
    ),
  );

const deadline = (part: Part) => {
  const approval = part.type === "step" && part.step.kind === "tool" ? part.step.call.approval : undefined;
  return approval?.state === "requested" && approval.expiresAt ? [Date.parse(approval.expiresAt)] : [];
};
// An open request with a deadline reads expired once it passes, so its mapping isn't kept.
const waiting = (part: Part) => deadline(part).length > 0;

// Bundlers replace `process.env.NODE_ENV`; a browser bundle without it throws here and stays quiet.
const development = () => {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
};

const hasToolResult = (part: UIPart) =>
  "toolCallId" in part &&
  ((part as ToolPart).approval?.approved !== undefined ||
    part.state === "approval-responded" ||
    part.state === "output-available" ||
    part.state === "output-error");

const STEERING = "steering-message";

const isSteer = (part: unknown, id: string) => {
  const { type, id: partId } = part as { type: string; id?: string };
  return type === STEERING && partId === id;
};

/**
 * Splits an assistant message at each `steering-message` part (D3), so a steer reads as the person's turn where the
 * model saw it: the parts before keep the message's id and metadata, the steer is a user message
 * `<id>:steer:<steer id>`, and the parts after it are `<id>:after:<steer id>`. Ids are only ever added while the
 * message streams, so a row never moves to other content.
 */
export function splitSteering<UI extends UIMessage>(message: UI): UI[] {
  // `steering-message` is in `ai` 7.1 and not in 7.0, which the peer range takes.
  const steering = (part: UIPart) => (part as { type: string }).type === STEERING;
  if (!message.parts.some(steering)) return [message];
  const pieces: UI[] = [];
  let piece: UI = { ...message, parts: [] };
  for (const part of message.parts) {
    if (!steering(part)) {
      piece.parts.push(part);
      continue;
    }
    const steer = part as unknown as { id: string; parts: UIPart[] };
    pieces.push(piece);
    pieces.push({ id: `${message.id}:steer:${steer.id}`, role: "user", parts: steer.parts } as UI);
    piece = { id: `${message.id}:after:${steer.id}`, role: message.role, parts: [] } as unknown as UI;
  }
  pieces.push(piece);
  return pieces;
}

/** Maps one UI message. `last` gives it the chat's status and error. */
export function fromUIMessage(
  message: UIMessage,
  last: { status?: ChatStatus | undefined; error?: { message: string } | undefined } | undefined,
  toolTitles?: ToolTitles,
): Message {
  const parts: Part[] = message.parts.flatMap(
    (part, index) => fromUIMessagePart(part, { messageId: message.id, index, toolTitles }) ?? [],
  );
  const mapped: Message = {
    id: message.id,
    role: message.role,
    status: last?.status === undefined ? "complete" : messageStatus(last.status),
    parts,
  };
  if (last?.error) mapped.error = { message: last.error.message };
  const metadata: unknown = message.metadata;
  if (typeof metadata === "object" && metadata !== null && !Array.isArray(metadata)) {
    mapped.metadata = metadata as Record<string, unknown>;
  }
  return mapped;
}

/**
 * A turn in numbers, from the AI SDK's message alone: its calls as Step Group's items, a status that says when it
 * needs you, how long it took from `metadata.createdAt` and `finishedAt`, and its `metadata.totalUsage` or `usage`.
 * `status` is the chat's, when the message is its last. Nothing is stored or guessed.
 */
export function summarizeTurn(message: UIMessage, options: SummarizeOptions = {}): TurnSummary {
  const mapped = fromUIMessage(message, options.status ? { status: options.status } : undefined);
  return summarize(mapped, stepStarts(message), { ...options, latest: options.status === "ready" });
}

// Each title reads the newest options when it's called, so a new function for the same tool needs no new mapping.
const viewOf = (options: ChatViewOptions<UIMessage>, name: string): ToolView | undefined =>
  (options.tools as ToolViews | undefined)?.[name] ?? options.dynamic?.[name];

function headings(options: ChatViewOptions<UIMessage>, read: () => ChatViewOptions<UIMessage>) {
  const names = [...Object.entries(options.tools ?? {}), ...Object.entries(options.dynamic ?? {})].flatMap(
    ([name, view]) => ((view as ToolView | undefined)?.heading !== undefined ? [name] : []),
  );
  if (names.length === 0) return undefined;
  const titles: ToolTitles = {};
  for (const name of names) {
    titles[name] = (call) => {
      const heading = viewOf(read(), name)?.heading;
      // Until its first chunk, a call's input is `undefined`; a heading reads it as empty.
      if (typeof heading === "function") return heading({ ...call, input: call.input ?? {} } as never);
      return heading ?? "";
    };
  }
  return titles;
}

// `tools` holds an object per tool, which may hold a preset's map of functions. Functions are read when called, so
// any two are the same here.
const sameEntries = (a: object | undefined, b: object | undefined, depth: number): boolean => {
  if (a === b || (typeof a === "function" && typeof b === "function")) return true;
  if (!a || !b || depth === 0) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) =>
      sameEntries(a[key as keyof typeof a] as object, b[key as keyof typeof b] as object, depth - 1),
    )
  );
};

function filesOf(draft: ChatDraft): FileList | undefined {
  const files = draft.attachments?.filter((attachment) => !attachment.error).map(({ file }) => file) ?? [];
  if (files.length === 0) return undefined;
  const transfer = new DataTransfer();
  for (const file of files) transfer.items.add(file);
  return transfer.files;
}

const dataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

// Files read up front, as the AI SDK's `convertFileListToFileUIParts` does, so `sendMessage` takes the message
// without awaiting and it's in `messages` or the queue by the time `sendMessage` returns.
async function readDraft(draft: ChatDraft): Promise<{ text: string; files: FileUIPart[] }> {
  const files = draft.attachments?.filter((attachment) => !attachment.error).map(({ file }) => file) ?? [];
  const parts = await Promise.all(
    files.map(
      async (file): Promise<FileUIPart> => ({
        type: "file",
        mediaType: file.type,
        filename: file.name,
        url: await dataUrl(file),
      }),
    ),
  );
  return { text: draft.text, files: parts };
}

// Once the message is in the chat, a failed turn shows as the chat's error.
const quietly = (sent: Promise<void>) => {
  sent.catch(() => {});
  return sent;
};

const isMessage = (value: unknown): value is UIMessage =>
  typeof value === "object" && value !== null && Array.isArray((value as { parts?: unknown }).parts);

const hasFiles = (message: UIMessage) => message.parts.some((part) => part.type === "file");

/**
 * A message's text parts, joined: Message's `text`, which editing starts from. `undefined` while it streams, when
 * Message shows no actions, so a chunk doesn't change it.
 */
export function messageText(message: Pick<Message, "parts" | "status">): string | undefined {
  if (streams(message)) return undefined;
  return message.parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");
}

function previewText(message: Message | undefined, limit: number): string {
  for (const part of message?.parts ?? []) {
    if (part.type !== "text") continue;
    let text = "";
    let length = 0;
    for (const [word] of part.text.matchAll(/\S+/g)) {
      if (text) {
        if (length + 1 >= limit) return `${text}…`;
        text += " ";
        length++;
      }
      for (const char of word) {
        if (length === limit) return `${text}…`;
        text += char;
        length++;
      }
    }
    if (text) return text;
  }
  return "";
}

export function chatTurnPreview(messages: readonly Message[], index: number) {
  const message = messages[index];
  const title = previewText(message, 100) || "Message";
  const sent = message && sentAt(message);
  const time = sent === undefined ? {} : { time: sent };
  for (let next = index + 1; next < messages.length; next++) {
    const reply = messages[next];
    if (reply?.role === "user") break;
    if (reply?.role !== "assistant") continue;
    const excerpt = previewText(reply, 240);
    if (excerpt) return { title, excerpt, ...time };
  }
  return { title, ...time };
}

/** When a message was sent, as an ISO date-time: its `createdAt`, else its `metadata.createdAt`. */
const sentAt = (message: Message): string | undefined => {
  if (message.createdAt) return message.createdAt;
  const at = createdAt(message);
  return Number.isFinite(at) ? new Date(at).toISOString() : undefined;
};

export function createMinimapTurnStart() {
  let previous: readonly Message[] = [];
  let turnStart = (_index: number) => false;
  return (messages: readonly Message[]) => {
    if (
      messages !== previous &&
      (messages.length !== previous.length ||
        messages.some((message, index) => {
          const before = previous[index];
          return message !== before && (message.role === "user" || before?.role === "user");
        }))
    ) {
      turnStart = (index) => messages[index]?.role === "user";
    }
    previous = messages;
    return turnStart;
  };
}

/** What Conversation Search reads of each message: its id and its Markdown text. */
export type SearchMessage = { id: string; text: string };

/**
 * Conversation Search's messages, from the chat view's: each message's text, empty while it streams, so the streaming
 * message is searched once it settles. The same array comes back while every message's text stands, so a streamed
 * chunk doesn't search the chat again.
 */
export function createSearchMessages(): (
  messages: readonly Pick<Message, "id" | "parts" | "status">[],
) => SearchMessage[] {
  let read: readonly object[] = [];
  let last: SearchMessage[] = [];
  return (messages) => {
    const next = messages.map((message, index): SearchMessage => {
      const before = last[index];
      // Earlier messages keep their objects, so only a changed one is read again.
      if (before && read[index] === message) return before;
      const text = messageText(message) ?? "";
      return before?.id === message.id && before.text === text ? before : { id: message.id, text };
    });
    read = messages;
    if (next.length !== last.length || next.some((entry, index) => entry !== last[index])) last = next;
    return last;
  };
}

/**
 * What saving an edit of the person's message with `id` does to the replies after it: kept on the old branch, or
 * removed. Steers not yet in the chat's history, and the pieces a steer splits an answer into, aren't replies.
 */
export function editNote(
  messages: readonly Pick<Message, "id" | "delivery">[],
  id: string,
  branches: boolean,
): string | undefined {
  const index = messages.findIndex((message) => message.id === id);
  const replies = messages
    .slice(index + 1)
    .filter((message) => !message.delivery && !/:(?:steer|after):/.test(message.id)).length;
  if (index === -1 || replies < 1) return undefined;
  const count = replies === 1 ? "1 reply" : `${replies} replies`;
  return branches
    ? `${count} ${replies === 1 ? "stays" : "stay"} on the old branch`
    : `${count} will be removed`;
}

/** The settled messages' text as one Markdown document, each under a "You" or "Assistant" heading. */
export function chatMarkdown(messages: readonly Pick<Message, "role" | "parts" | "status">[]): string {
  const sections = messages.flatMap((message) => {
    const text = messageText(message);
    return text ? [`## ${message.role === "user" ? "You" : "Assistant"}\n\n${text}\n`] : [];
  });
  return sections.join("\n");
}

function queueItem(message: UIMessage): QueueItem {
  const parts = message.parts as UIPart[];
  const text = parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");
  const files = parts.flatMap((part) => (part.type === "file" ? [part.filename ?? "File"] : []));
  return { id: message.id, title: text || files.join(", "), status: "pending" };
}

let steerCount = 0;
const NO_BRANCHES: Readonly<Record<string, Branch>> = {};

/**
 * The chat view: maps an AI SDK chat to the components' messages and wires their handlers to it. One per chat on
 * screen, since it remembers which message was stopped. `options` defaults to none: every tool shows, titled by its
 * part's `title` or its name.
 */
export function createChatView<UI extends UIMessage = UIMessage>(
  options: ChatViewOptions<UI> = {},
): ChatView<UI> {
  let current: ChatViewOptions<UI> = options;
  let titles: ToolTitles | undefined;
  let hidden: Set<string>;
  let kinds: Record<string, ToolSummary> | undefined;
  // Bumped by new options, so earlier messages are mapped again under them.
  let version = 0;
  // Approval ids the view denied as expired, requests with a deadline not yet watched, and the timers that deny.
  const expired = new Set<string>();
  const deadlines = new Map<string, string>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const setOptions = (options: ChatViewOptions<UI>) => {
    if (options.approvals !== current.approvals) {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    }
    current = options;
    titles = headings(options as ChatViewOptions<UIMessage>, () => current as ChatViewOptions<UIMessage>);
    hidden = new Set(
      [...Object.entries(options.tools ?? {}), ...Object.entries(options.dynamic ?? {})].flatMap(
        ([name, view]) => ((view as ToolView | undefined)?.hidden ? [name] : []),
      ),
    );
    const worded = [...Object.entries(options.tools ?? {}), ...Object.entries(options.dynamic ?? {})].flatMap(
      ([name, view]) => {
        const words = (view as ToolView | undefined)?.summary;
        return words ? [[name, words as ToolSummary] as const] : [];
      },
    );
    kinds = worded.length > 0 ? Object.fromEntries(worded) : undefined;
    version++;
  };
  setOptions(options);
  // `step-start` parts are dropped by mapping, so each mapped message's count is kept beside it.
  const stepCounts = new WeakMap<object, number>();
  const summaries = new Map<string, TurnSummary>();
  // When each turn started: a continuation after an approval writes a later `createdAt` over the first.
  const starts = new Map<string, number>();
  const summarized = (messages: ChatViewMessage<UI>[]) => {
    for (const message of messages) {
      if (message.role !== "assistant" || message.summary) continue;
      const previous = summaries.get(message.id);
      const latest = message === messages.at(-1);
      const created = createdAt(message);
      const known = starts.get(message.id);
      if (created <= (known ?? Number.POSITIVE_INFINITY)) starts.set(message.id, created);
      const startedAt = starts.get(message.id);
      message.summary = summarize(
        message,
        stepCounts.get(message) ?? 0,
        { previous, latest, startedAt },
        kinds,
      );
      summaries.set(message.id, message.summary);
    }
    return messages;
  };
  // `AbstractChat` writes only the turn's own message, almost always the last. A state whose `snapshot` returns its
  // argument (Angular's) streams into the same object, so an entry is kept only while its last part is unchanged.
  // An entry holding a request with a deadline is kept only until then, so it reads expired after it.
  const cache = new WeakMap<UIMessage, { mapped: ChatViewMessage<UI>[]; key: unknown[]; until?: number }>();
  let aborted: string | undefined;
  let stopping = false;
  let stopped = false;

  const view = (message: UIMessage, last?: Parameters<typeof fromUIMessage>[1]): ChatViewMessage<UI> => {
    const mapped = fromUIMessage(message, last, titles);
    const provided = providerExecuted(message);
    mapped.parts = mapped.parts.flatMap((part) => {
      if (part.type === "step" && part.step.kind === "tool") {
        const { call } = part.step;
        if (hidden.has(call.name) || (call.nativeName && hidden.has(call.nativeName))) return [];
        if (call.approval) approve(call, mapped);
        const scope = offered(call.name, provided.has(call.toolCallId))?.scopeText();
        // A `UIMessage` output, like a subagent's progress, is mapped as a message is, under the call's id.
        const output: unknown = call.output?.value;
        const nested = isMessage(output)
          ? view({ ...output, id: call.toolCallId }, last && { status: last.status }).parts
          : undefined;
        if (scope || nested) {
          const step = {
            ...part.step,
            ...(scope && { alwaysScope: scope }),
            ...(nested && { parts: nested }),
          };
          return [{ ...part, step }];
        }
      }
      // Only the running turn streams; a stopped or failed one leaves its text `streaming`.
      if (
        (part.type === "text" || part.type === "reasoning") &&
        part.state === "streaming" &&
        !isRunning(last?.status ?? "ready")
      ) {
        return [{ ...part, state: "done" as const }];
      }
      return [part];
    });
    replaced(mapped.parts);
    stepCounts.set(mapped, stepStarts(message));
    return mapped as ChatViewMessage<UI>;
  };

  // A call to a tool the message calls again later, like a todo list an agent rewrites as it works, is marked
  // `replaced`, so a preset can show only the newest in full.
  const replaced = (parts: Part[]) => {
    const seen = new Set<string>();
    for (let index = parts.length - 1; index >= 0; index--) {
      const part = parts[index] as Part;
      if (part.type !== "step" || part.step.kind !== "tool") continue;
      const { name } = part.step.call;
      if (seen.has(name)) parts[index] = { ...part, step: { ...part.step, replaced: true } } as Part;
      seen.add(name);
    }
  };

  // The approval as the person sees it: expired, or always allowed under a rule that holds. While a decision is in
  // flight, Confirmation's own lock shows "Sending" from the promise `approve` returns.
  const approve = (call: ToolCall, message: Message) => {
    const approval = { ...(call.approval as Approval) };
    call.approval = approval;
    const { approvals } = current;
    const expiresAt =
      approval.state === "requested" || approval.decision?.approved === false
        ? approvals?.expiresAt(call, message)
        : undefined;
    const past = expiresAt !== undefined && Date.parse(expiresAt) <= (approvals?.now() ?? Date.now());
    if (approval.state === "requested") {
      if (expiresAt) {
        approval.expiresAt = expiresAt;
        if (!expired.has(approval.approvalId)) deadlines.set(approval.approvalId, expiresAt);
      }
      if (past) approval.state = "expired";
    } else if (
      approval.decision?.approved === false &&
      approval.state !== "auto" &&
      (expired.has(approval.approvalId) || (past && approval.decision.reason === EXPIRED))
    ) {
      approval.state = "expired";
      call.outcome = "cancelled";
    } else if (approval.decision?.approved) {
      // The server's automatic approval under a rule, or the person's Always allow, says so in its reason.
      const scope = alwaysScopeOf(approval.decision.reason);
      if (scope) approval.decision = { ...approval.decision, always: true, scope };
    }
  };

  // With `onExpire: "deny"`, a request past its deadline is denied once, so the run doesn't wait on it.
  const watch = (chat: ChatLike<UI>) => {
    const { approvals } = current;
    if (approvals?.onExpire !== "deny") return deadlines.clear();
    for (const [approvalId, expiresAt] of deadlines) {
      deadlines.delete(approvalId);
      if (timers.has(approvalId) || expired.has(approvalId)) continue;
      // A timer waits at most 2^31 - 1 ms, so one set for later wakes early and waits again.
      const arm = () => {
        const wait = Date.parse(expiresAt) - approvals.now();
        timers.set(approvalId, setTimeout(deny, Math.min(Math.max(wait, 0), 2 ** 31 - 1)));
      };
      const deny = () => {
        if (Date.parse(expiresAt) > approvals.now()) return arm();
        timers.delete(approvalId);
        expired.add(approvalId);
        void chat.addToolApprovalResponse({ id: approvalId, approved: false, reason: EXPIRED });
      };
      arm();
    }
  };

  const warned = new Set<string>();
  const offered = (name: string, provider: boolean) => {
    if (!current.approvals || !(current.tools as Record<string, ToolView> | undefined)?.[name]?.always)
      return;
    if (!provider) return current.approvals;
    if (development() && !warned.has(name)) {
      warned.add(name);
      console.warn(
        `createChatView: \`always\` is ignored on \`${name}\`, which the provider runs: the server's toolApproval never sees its calls.`,
      );
    }
  };

  // Runs before a steer are done once it arrives, so they keep their objects while the tail streams.
  const pieces = new Map<string, { mapped: ChatViewMessage<UI>; key: unknown[] }>();
  // A piece's own id, for Retry, which names the AI SDK's message.
  const sources = new Map<string, string>();
  const piece = (message: UIMessage) => {
    const key = [
      version,
      current.approvals?.revision,
      message.parts.length,
      JSON.stringify(message.parts.at(-1)),
    ];
    const entry = pieces.get(message.id);
    if (entry?.key.every((value, index) => value === key[index])) return entry.mapped;
    const mapped = view(message);
    if (!mapped.parts.some(waiting)) pieces.set(message.id, { mapped, key });
    return mapped;
  };
  // The row a steer showed in before an assistant message held it, so the row keeps its key once the part arrives.
  const steerRows = new Map<string, string>();
  const renamed = (message: UIMessage) => (each: UIMessage) => {
    const prefix = `${message.id}:steer:`;
    const id = each.id.startsWith(prefix) ? steerRows.get(each.id.slice(prefix.length)) : undefined;
    return id ? ({ ...each, id } as UIMessage) : each;
  };
  // A piece with nothing to show is left out, unless it's the last and still has something to say.
  const split = (message: UIMessage, last?: Parameters<typeof fromUIMessage>[1], stopped = false) => {
    const split = splitSteering(withRead(message)).map(renamed(message));
    let tail = split.pop() as UIMessage;
    if (split.length === 0) {
      const mapped = view(tail, last);
      if (stopped) mapped.status = "aborted";
      return [mapped];
    }
    // The turn's tokens go with its last piece, which settles with the turn and maps again as they arrive; the
    // first piece keeps the rest, and its object while the tail streams.
    const { usage, totalUsage, runs, ...rest } = (message.metadata ?? {}) as Record<string, unknown>;
    split[0] = { ...(split[0] as UIMessage), metadata: rest };
    tail = { ...tail, metadata: { usage, totalUsage, runs } };
    for (const each of [...split, tail]) if (each.id !== message.id) sources.set(each.id, message.id);
    const mapped = [...split.map(piece), view(tail, last)];
    const end = mapped.at(-1) as ChatViewMessage<UI>;
    if (stopped) end.status = "aborted";
    const quiet = end.status === "complete";
    return mapped.filter((each) => each.parts.length > 0 || (each === end && !quiet));
  };

  const earlier = (message: UIMessage) => {
    const part = message.parts.at(-1) as Record<string, unknown> | undefined;
    const key = [
      version,
      current.approvals?.revision,
      message.parts.length,
      part,
      part?.state,
      part?.text,
      part?.input,
      part?.output,
    ];
    const entry = cache.get(message);
    const fresh = entry?.until === undefined || (current.approvals?.now() ?? Date.now()) < entry.until;
    if (fresh && entry?.key.every((value, index) => value === key[index])) return entry.mapped;
    const mapped = split(message);
    const until = mapped.flatMap((each) => each.parts.flatMap(deadline));
    cache.set(message, until.length > 0 ? { mapped, key, until: Math.min(...until) } : { mapped, key });
    return mapped;
  };

  const lastAssistant = (chat: ChatLike<UI>) => {
    const last = chat.messages.at(-1);
    return last?.role === "assistant" ? last.id : undefined;
  };

  // Steers the run hasn't read yet, by id, shown after the message they went into. `delivery` is `undefined` once
  // the server said the run took one that streams no part of its own. `turn` is the last user message then, and
  // `steps` how many model steps its answer had started.
  type PendingSteer = {
    id: string;
    text: string;
    anchor: string | undefined;
    turn: string | undefined;
    steps: number;
    delivery: "steering" | "not-sent" | undefined;
    row?: ChatViewMessage<UI>;
  };
  const steers = new Map<string, PendingSteer>();
  // Steers a run read without a part of its own, like a `HarnessAgent`'s, by the message that read them: each goes
  // before the model step that started after it, as a `steering-message` part would.
  const readSteers = new Map<string, { id: string; text: string; step: number }[]>();
  const withRead = (message: UIMessage): UIMessage => {
    const read = readSteers
      .get(message.id)
      ?.filter((steer) => !message.parts.some((part) => isSteer(part, steer.id)));
    if (!read?.length) return message;
    const parts: UIPart[] = [];
    let step = 0;
    for (const part of message.parts as UIPart[]) {
      if (part.type === "step-start") {
        for (const steer of read)
          if (steer.step === step)
            parts.push({
              type: STEERING,
              id: steer.id,
              parts: [{ type: "text", text: steer.text }],
            } as unknown as UIPart);
        step++;
      }
      parts.push(part);
    }
    return { ...message, parts } as UIMessage;
  };
  let sending: ChatSendOptions = {};
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of listeners) listener();
  };
  const lastUser = (chat: ChatLike<UI>) => chat.messages.findLast((message) => message.role === "user")?.id;
  // A row keeps the id the steer gets once its part arrives, so the row stays where it is.
  const steerRow = (steer: PendingSteer) => {
    if (steer.row && steer.row.delivery === steer.delivery) return steer.row;
    const id = steer.anchor ? `${steer.anchor}:steer:${steer.id}` : `steer:${steer.id}`;
    if (!steer.anchor) steerRows.set(steer.id, id);
    const row = fromUIMessage(
      { id, role: "user", parts: [{ type: "text", text: steer.text }] } as UIMessage,
      undefined,
    ) as ChatViewMessage<UI>;
    if (steer.delivery) row.delivery = steer.delivery;
    steer.row = row;
    return row;
  };
  const arrived = (chat: ChatLike<UI>, id: string, anchor: string | undefined) => {
    for (let index = chat.messages.length - 1; index >= 0; index--) {
      const message = chat.messages[index] as UIMessage;
      if (message.parts.some((each) => isSteer(each, id))) return true;
      if (message.id === anchor) return false;
    }
    return false;
  };
  const waits = (chat: ChatLike<UI>) => waitsOnPerson(chat) && chat.messages.at(-1)?.id !== aborted;
  // The answer a steer went into: the message it was sent during, else the first answer after its turn.
  const answerOf = (chat: ChatLike<UI>, steer: Pick<PendingSteer, "anchor" | "turn">) => {
    if (steer.anchor) return chat.messages.find((message) => message.id === steer.anchor);
    const at = chat.messages.findIndex((message) => message.id === steer.turn);
    return chat.messages.slice(at + 1).find((message) => message.role === "assistant");
  };
  // A run that streams no part for a steer read it once its next model step starts: a harness hands a steer to its
  // next model request. A steer the run didn't read before its turn ended, or the queue started the next, wasn't
  // sent. A turn waiting on an approval or a tool's output hasn't ended: its next step can still read it.
  const settleSteers = (chat: ChatLike<UI>, running: boolean) => {
    for (const steer of [...steers.values()]) {
      if (arrived(chat, steer.id, steer.anchor)) {
        steers.delete(steer.id);
        continue;
      }
      if (steer.delivery !== "steering") continue;
      const answer = answerOf(chat, steer);
      if (answer && stepStarts(answer) > steer.steps) {
        steers.delete(steer.id);
        readSteers.set(answer.id, [
          ...(readSteers.get(answer.id) ?? []),
          { id: steer.id, text: steer.text, step: steer.steps },
        ]);
      } else if ((!running && !waits(chat)) || lastUser(chat) !== steer.turn) steer.delivery = "not-sent";
    }
  };
  const withSteers = (mapped: ChatViewMessage<UI>[]) => {
    if (steers.size === 0) return mapped;
    const rows = [...mapped];
    for (const steer of steers.values()) {
      const { anchor } = steer;
      const at = anchor
        ? rows.findLastIndex((row) => row.id === anchor || row.id.startsWith(`${anchor}:`))
        : -1;
      rows.splice(at === -1 ? rows.length : at + 1, 0, steerRow(steer));
    }
    return rows;
  };

  // The rows Edit and Regenerate reach are `revisable`: a person's message that isn't a steer, and the last piece of
  // each answer. With `branches`, each carries its message's `branch`, one object while its place and the chat's
  // running don't change.
  const revised = new WeakMap<ChatViewMessage<UI>, ChatViewMessage<UI>>();
  const branched = (
    rows: ChatViewMessage<UI>[],
    branches: Readonly<Record<string, Branch>>,
    disabled: boolean,
  ) => {
    const last = new Map<string, ChatViewMessage<UI>>();
    for (const row of rows) if (row.role === "assistant") last.set(sources.get(row.id) ?? row.id, row);
    return rows.map((row) => {
      const source = sources.get(row.id) ?? row.id;
      if (row.role === "user" ? source !== row.id : last.get(source) !== row) return row;
      const at = branches[source];
      const kept = revised.get(row);
      if (
        kept &&
        kept.branch?.index === at?.index &&
        kept.branch?.count === at?.count &&
        kept.branch?.key === at?.key &&
        (!at || kept.branch?.disabled === disabled)
      )
        return kept;
      const next: ChatViewMessage<UI> = { ...row, revisable: true };
      if (at) next.branch = { ...at, disabled };
      revised.set(row, next);
      return next;
    });
  };

  const queueItems = new WeakMap<object, QueueItem>();
  let queue: { list: readonly UIMessage[]; items: QueueItem[] } = { list: [], items: [] };
  const queued = (chat: ChatLike<UI>) => {
    const list = chat.experimental_queuedMessages ?? [];
    if (list === queue.list) return queue.items;
    const items = list.map((message) => {
      const item = queueItems.get(message) ?? queueItem(message);
      queueItems.set(message, item);
      return item;
    });
    const same = items.length === queue.items.length && items.every((item, at) => item === queue.items[at]);
    queue = { list, items: same ? queue.items : items };
    return queue.items;
  };

  const prompts = new WeakMap<UIMessage, string>();
  let sent: readonly string[] = [];
  const history = (chat: ChatLike<UI>) => {
    const texts: string[] = [];
    for (const message of chat.messages) {
      if (message.role !== "user") continue;
      let text = prompts.get(message);
      if (text === undefined) {
        text = message.parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");
        prompts.set(message, text);
      }
      if (text.trim()) texts.push(text);
    }
    if (texts.length !== sent.length || texts.some((text, at) => text !== sent[at])) sent = texts;
    return sent;
  };

  // Equal counts keep the last object, since chat states copy the streaming message on every chunk.
  let counted: ChatUsage | undefined;
  const usage = (chat: ChatLike<UI>) => {
    let context: TokenUsage | undefined;
    for (let at = chat.messages.length - 1; at >= 0 && !context; at--) {
      const { role, metadata } = chat.messages[at] as UIMessage;
      if (role !== "assistant" || typeof metadata !== "object" || metadata === null) continue;
      // The last step's `usage`, or a request's `totalUsage` from a route that sent only that.
      const { usage, totalUsage } = metadata as { usage?: unknown; totalUsage?: unknown };
      context = usageOf(usage ?? totalUsage);
    }
    const { usage: thread, cost } = threadUsage(chat.messages);
    const found: ChatUsage | undefined =
      context && thread
        ? { context, thread, ...(cost !== undefined && { cost }), currency: "USD" }
        : undefined;
    if (JSON.stringify(found) !== JSON.stringify(counted)) counted = found;
    return counted;
  };

  return {
    setOptions(options) {
      if (
        !sameEntries(options.tools, current.tools, 3) ||
        !sameEntries(options.dynamic, current.dynamic, 3) ||
        options.approvals !== current.approvals
      )
        setOptions(options);
      else current = options;
    },
    read(chat) {
      rememberApprovalRules(chat.sendMessage, current.approvals);
      const { messages, status, error } = chat;
      const running = isRunning(status);
      // A turn that started after the stop, from here or by the host, ends "Stopped".
      if (running && !stopping) {
        aborted = undefined;
        stopped = false;
      }
      settleSteers(chat, running);
      const lastIndex = messages.length - 1;
      const mapped = messages.flatMap((message, index) => {
        if (index < lastIndex) return earlier(message);
        return split(message, { status, error }, !running && message.id === aborted);
      });
      watch(chat);
      const rows = summarized(mapped);
      const tree = current.branches ? current.branches.record(messages) : undefined;
      return {
        // Its changes reach `listeners` too, since they change what `read` returns but not the chat.
        connection: current.connection?.read(chat, changed),
        messages: withSteers(branched(rows, tree?.branches ?? NO_BRANCHES, running)),
        status,
        activityStatus: status === "ready" && stopped ? "aborted" : status,
        running,
        // Read only when asked, so a binding that reads the messages doesn't follow the queue too.
        get queued() {
          return queued(chat);
        },
      };
    },
    queued,
    waiting: waits,
    history,
    usage,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    actions(chat, given) {
      // The composer's options, which the conversation's Retry on a steer sends with too.
      if (given) sending = given;
      const send = given ?? sending;
      const decide = (approval: Approval, approved: boolean, decision?: ChatDecision) => {
        clearTimeout(timers.get(approval.approvalId));
        timers.delete(approval.approvalId);
        return Promise.resolve(
          chat.addToolApprovalResponse(
            toApprovalResponse(
              approval,
              decision?.reason === undefined ? { approved } : { approved, reason: decision.reason },
            ),
          ),
        );
      };
      const find = (matches: (part: ToolPart) => boolean) => {
        for (const message of chat.messages) {
          for (const part of message.parts as UIPart[]) {
            if ("toolCallId" in part && matches(part as ToolPart)) return part as ToolPart;
          }
        }
        return undefined;
      };

      const addOutput = async (
        toolCallId: string,
        result: { output: unknown } | { state: "output-error"; errorText: string },
      ) => {
        const part = find((each) => each.toolCallId === toolCallId);
        if (!part) throw new Error(`The chat has no tool call ${toolCallId}`);
        if (part.state !== "input-available")
          throw new Error(`Tool call ${toolCallId} isn't waiting for output`);
        if (!chat.addToolOutput) throw new Error("The chat has no addToolOutput");
        await chat.addToolOutput({ tool: toolName(part), toolCallId, ...result });
      };

      // Editing or regenerating empties the AI SDK's queue, and continuing leaves it paused; sending its messages
      // again keeps them, to go after this turn.
      const keepingQueue = (start: () => Promise<void>) => {
        const kept = [...(chat.experimental_queuedMessages ?? [])];
        const run = start();
        // Every AI SDK chat's `sendMessage` takes a message as well.
        const sendMessage = chat.sendMessage as unknown as (message: UIMessage) => Promise<void>;
        for (const each of kept) {
          chat.experimental_removeQueuedMessage?.(each.id);
          quietly(sendMessage(each));
        }
        return run;
      };
      // The versions shown now, kept before the chat replaces them.
      const record = () => (current.branches ? current.branches.record(chat.messages) : undefined);
      // A turn that's still running stops first, so the new one doesn't race it.
      const settle = async () => {
        if (isRunning(chat.status)) await actions.stop();
        aborted = undefined;
        record();
      };

      const queuedMessage = (id: string) => {
        const message = chat.experimental_queuedMessages?.find((each) => each.id === id);
        if (!message) throw new Error(`The chat has no queued message ${id}`);
        return message;
      };

      const actions: ChatActions = {
        submit(draft) {
          aborted = undefined;
          if (!send.queue) {
            const files = filesOf(draft);
            return chat.sendMessage(files ? { text: draft.text, files } : { text: draft.text });
          }
          // Settles once the AI SDK has it: from idle, `sendMessage` settles only as the turn it starts ends.
          return readDraft(draft).then((message) => void quietly(chat.sendMessage(message)));
        },
        async stop() {
          if (!isRunning(chat.status)) return chat.stop();
          stopping = true;
          stopped = true;
          aborted = lastAssistant(chat);
          try {
            await chat.stop();
          } finally {
            stopping = false;
            aborted = lastAssistant(chat) ?? aborted;
          }
        },
        retry(id) {
          aborted = undefined;
          const messageId = sources.get(id) ?? id;
          const message = chat.messages.find((candidate) => candidate.id === messageId);
          // Regenerating would drop a steer the person sent; continuing sends it to the model as their turn.
          const continues =
            message?.role === "assistant" &&
            message.parts.some((part) => hasToolResult(part) || (part as { type: string }).type === STEERING);
          record();
          return keepingQueue(() => (continues ? chat.sendMessage() : chat.regenerate({ messageId })));
        },
        approve: (approval, decision) => decide(approval, true, decision),
        deny: (approval, decision) => decide(approval, false, decision),
        alwaysAllow(approval, decision) {
          const part = find((each) => each.approval?.id === approval.approvalId);
          const name = part && toolName(part);
          const rules = name ? offered(name, part.providerExecuted === true) : undefined;
          if (!name || !rules) return decide(approval, true, decision);
          rules.allow(name, chat.id, approval.approvalId);
          return decide(approval, true, { reason: alwaysReason(rules.scopeText()) });
        },
        answer: (toolCallId, output) => addOutput(toolCallId, { output }),
        answerError: (toolCallId, errorText) => addOutput(toolCallId, { state: "output-error", errorText }),
        async removeQueued(id) {
          chat.experimental_removeQueuedMessage?.(id);
        },
        async sendQueuedNow(id) {
          queuedMessage(id);
          const sent = chat.experimental_sendQueuedMessageNow?.(id);
          if (sent) quietly(sent);
        },
        async editQueued(id) {
          if (hasFiles(queuedMessage(id))) throw new Error("A queued message with files can't be edited");
          chat.experimental_removeQueuedMessage?.(id);
        },
        async steer(draft) {
          const { steer } = send;
          if (!steer) throw new Error("No steer was passed");
          if (filesOf(draft)) throw new Error("A steer sends text only");
          const id = `steer-${Date.now().toString(36)}-${++steerCount}`;
          const anchor = lastAssistant(chat);
          const turn = lastUser(chat);
          const outcome = (await steer(draft.text, { id })) as { type?: unknown } | undefined;
          // A part that arrived first, or a run that ended reading it, leaves nothing to show.
          if (arrived(chat, id, anchor)) return;
          // The run has it from now: a model step that started before this didn't read it.
          const answer = answerOf(chat, { anchor, turn });
          const steps = answer ? stepStarts(answer) : 0;
          const delivery =
            outcome?.type === "not-delivered" || (!isRunning(chat.status) && !waits(chat))
              ? "not-sent"
              : outcome?.type === "delivered"
                ? undefined
                : "steering";
          steers.set(id, { id, text: draft.text, anchor, turn, steps, delivery });
          changed();
        },
        async stopAndSend(draft) {
          aborted = undefined;
          const queuedNow = chat.experimental_sendQueuedMessageNow;
          if (send.queue && queuedNow && isRunning(chat.status)) {
            const before = new Set(chat.experimental_queuedMessages?.map((message) => message.id));
            // Settles once it's queued, since a turn runs.
            await chat.sendMessage(await readDraft(draft));
            const added = chat.experimental_queuedMessages?.find((message) => !before.has(message.id));
            if (added) void queuedNow.call(chat, added.id);
            return;
          }
          const message = await readDraft(draft);
          await actions.stop();
          quietly(chat.sendMessage(message));
        },
        resend(messageId) {
          const steer = [...steers.values()].find((each) => each.row?.id === messageId);
          if (!steer) return Promise.reject(new Error(`No steer ${messageId} to send again`));
          steers.delete(steer.id);
          changed();
          return actions.submit({ text: steer.text });
        },
        async edit(messageId, text) {
          if (chat.messages.find((each) => each.id === messageId)?.role !== "user")
            throw new Error(`The chat has no user message ${messageId}`);
          await settle();
          const message = chat.messages.find((each) => each.id === messageId);
          if (message?.role !== "user") throw new Error(`The chat has no user message ${messageId}`);
          const files = message.parts.filter((part) => part.type === "file") as FileUIPart[];
          return keepingQueue(() =>
            chat.sendMessage(files.length > 0 ? { text, files, messageId } : { text, messageId }),
          );
        },
        async regenerate(id) {
          const messageId = sources.get(id) ?? id;
          if (!chat.messages.some((each) => each.id === messageId))
            throw new Error(`The chat has no message ${id}`);
          await settle();
          return keepingQueue(() => chat.regenerate({ messageId }));
        },
        switchBranch(id, index) {
          const { branches } = current;
          if (!branches || isRunning(chat.status)) return false;
          record();
          const messages = branches.select(sources.get(id) ?? id, index);
          if (!messages) return false;
          try {
            if (chat.setMessages) chat.setMessages(messages);
            else (chat as unknown as { messages: UI[] }).messages = messages;
          } catch {
            // A chat whose messages can't be written keeps the versions it shows.
            record();
            return false;
          }
          chat.clearError?.();
          return true;
        },
        async rewind(id) {
          const messageId = sources.get(id) ?? id;
          if (chat.messages.find((each) => each.id === messageId)?.role !== "user")
            throw new Error(`The chat has no user message ${id}`);
          await settle();
          // Stopping, or a rewind that ran first, may have removed it meanwhile.
          const at = chat.messages.findIndex((each) => each.id === messageId);
          const message = chat.messages[at];
          if (message?.role !== "user") throw new Error(`The chat has no user message ${id}`);
          const kept = chat.messages.slice(0, at);
          if (chat.setMessages) chat.setMessages(kept);
          else (chat as unknown as { messages: UI[] }).messages = kept;
          chat.clearError?.();
          return message.parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("");
        },
      };
      // In place, so Stop and send, edit and regenerate stop through the connection too.
      return current.connection
        ? Object.assign(actions, current.connection.actions(chat, { ...actions }))
        : actions;
    },
  };
}

// One view per chat, shared by every component given it, so the conversation shows the message the composer's Stop
// stopped. A chat is known by its `sendMessage`, which every binding keeps for the chat's life.
const views = new WeakMap<object, ChatView<never>>();
const viewApprovalRules = new WeakMap<object, ApprovalRules>();

function rememberApprovalRules(sendMessage: object, rules: ApprovalRules | undefined) {
  if (rules) viewApprovalRules.set(sendMessage, rules);
  else viewApprovalRules.delete(sendMessage);
}

export function approvalRulesFor(sendMessage: object) {
  return viewApprovalRules.get(sendMessage);
}

/** The chat's one view, made on first use; new `options` reach it through `setOptions`. */
export function chatViewFor<UI extends UIMessage>(
  chat: Pick<ChatLike<UI>, "sendMessage">,
  options?: ChatViewOptions<UI>,
): ChatView<UI> {
  if (options) rememberApprovalRules(chat.sendMessage, options.approvals);
  let view = views.get(chat.sendMessage) as ChatView<UI> | undefined;
  if (!view) {
    view = createChatView(options);
    views.set(chat.sendMessage, view as ChatView<never>);
  } else if (options) view.setOptions(options);
  return view;
}
