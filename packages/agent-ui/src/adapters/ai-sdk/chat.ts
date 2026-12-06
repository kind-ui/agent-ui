// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { ChatStatus, FileUIPart, UIMessage } from "ai";
import type { Approval, Message, Part, ToolCall } from "../../types/index.js";
import { toApprovalResponse } from "./approval.js";
import { fromUIMessagePart, type ToolTitles, type UIPart } from "./parts.js";
import { type ApprovalRules, alwaysReason, alwaysScopeOf } from "./rules.js";
import { fromChatStatus } from "./status.js";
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
  sendMessage(message?: { text: string; files?: FileList | FileUIPart[] }): Promise<void>;
  regenerate(options?: { messageId?: string }): Promise<void>;
  stop(): Promise<void>;
  addToolApprovalResponse(response: {
    id: string;
    approved: boolean;
    reason?: string;
  }): void | PromiseLike<void>;
  /** Answers a client tool, one without `execute`. Every AI SDK chat has it; `actions.answer` needs it. */
  addToolOutput?(output: {
    tool: string;
    toolCallId: string;
    state?: "output-available" | "output-error";
    output?: unknown;
    errorText?: string;
  }): void | PromiseLike<void>;
}

/** How the chat view shows one tool. Each layer's renderers add keys of their own. */
export interface ToolView<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** The call in words, like "Read `sign-in.ts`", code in backticks. It wins over `toolTitles` and the part's `title`. */
  heading?: string | ((call: ToolHeadingProps<UI, Name>) => string);
  /** Leaves the call out of the messages, for internal tools. */
  hidden?: boolean;
  /**
   * Offers Always allow on the tool's approvals, with `approvals`. Set it only for tools the server lists in
   * `toolApprovalWithRules`'s `alwaysAllowable`, which decides. Ignored on a provider-executed call, like a coding
   * agent's built-in `bash`, whose approvals the server's `toolApproval` never sees.
   */
  always?: boolean;
}

/** How the chat view shows each tool, by name. A name the chat's tools don't have is a type error. */
export type ToolViews<UI extends UIMessage = UIMessage> = { [Name in ToolName<UI>]?: ToolView<UI, Name> };

/** How `createChatView` shows the chat. */
export interface ChatViewOptions<UI extends UIMessage = UIMessage> {
  /** How each tool shows, by name: its `heading`, `hidden` to leave it out, `always` to offer Always allow. */
  tools?: ToolViews<UI>;
  /** Titles by tool name, as `fromUIMessages` takes them. Superseded by a tool's `heading`, which wins. */
  toolTitles?: ToolTitles;
  /** The person's Always allow rules and when requests expire, from `createApprovalRules`. */
  approvals?: ApprovalRules;
}

/** The chat as `read` maps it. */
export interface ChatViewState<UI extends UIMessage = UIMessage> {
  /** The chat's messages, mapped. Every message but the last keeps its object while it's unchanged. */
  messages: ChatViewMessage<UI>[];
  /** The chat's own status. */
  status: ChatStatus;
  /** The chat is sending or streaming a turn, so Composer shows Stop. */
  running: boolean;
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
  /** Sends the draft. Settles when the turn ends, so the composer stays pending until then. */
  submit(draft: ChatDraft): Promise<void>;
  /** Stops the turn. Its message reads `aborted` ("Stopped") until the next send. */
  stop(): Promise<void>;
  /**
   * Tries a failed message again: a turn that failed after an approval or a tool output continues, so the approval
   * stays on screen and nobody is asked again; any other failed message is regenerated.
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
}

/** What `createChatView` returns. */
export interface ChatView<UI extends UIMessage = UIMessage> {
  /** Maps the chat as it is now. Call it on every change: it maps only the last message again. */
  read(chat: ChatLike<UI>): ChatViewState<UI>;
  /** The handlers for `chat`. They read it when called, so they can be made once per chat. */
  actions(chat: ChatLike<UI>): ChatActions;
  /**
   * Takes new options and keeps what the view remembers, like a stopped message. Options equal entry by entry to
   * the current ones map nothing again, and a function is read when it's called, so an inline `tools` object is
   * fine.
   */
  setOptions(options: ChatViewOptions<UI>): void;
}

const isRunning = (status: ChatStatus) => status === "submitted" || status === "streaming";

/** The reason the view denies an expired request with. */
const EXPIRED = "Expired";

type ToolPart = Extract<UIPart, { toolCallId: string }>;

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
    status: last?.status === undefined ? "complete" : fromChatStatus(last.status),
    parts,
  };
  if (last?.error) mapped.error = { message: last.error.message };
  const metadata: unknown = message.metadata;
  if (typeof metadata === "object" && metadata !== null && !Array.isArray(metadata)) {
    mapped.metadata = metadata as Record<string, unknown>;
  }
  return mapped;
}

// Each title reads the newest options when it's called, so a new function for the same tool needs no new mapping.
function headings(options: ChatViewOptions<UIMessage>, read: () => ChatViewOptions<UIMessage>) {
  const names = new Set(Object.keys(options.toolTitles ?? {}));
  for (const [name, view] of Object.entries(options.tools ?? {}))
    if (view?.heading !== undefined) names.add(name);
  if (names.size === 0) return undefined;
  const titles: ToolTitles = {};
  for (const name of names) {
    titles[name] = (call) => {
      const { tools, toolTitles } = read();
      const heading = (tools as ToolViews | undefined)?.[name]?.heading;
      // Until its first chunk, a call's input is `undefined`; a heading reads it as empty.
      if (typeof heading === "function") return heading({ ...call, input: call.input ?? {} } as never);
      if (heading !== undefined) return heading;
      const entry = toolTitles?.[name];
      return (typeof entry === "function" ? entry(call) : entry) ?? "";
    };
  }
  return titles;
}

// `tools` holds an object per tool, which may hold a preset's map of functions; `toolTitles` a string or function
// per tool. Functions are read when called, so any two are the same here.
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
      Object.entries(options.tools ?? {}).flatMap(([name, view]) =>
        (view as ToolView)?.hidden ? [name] : [],
      ),
    );
    version++;
  };
  setOptions(options);
  // `AbstractChat` writes only the turn's own message, almost always the last. A state whose `snapshot` returns its
  // argument (Angular's) streams into the same object, so an entry is kept only while its last part is unchanged.
  // An entry holding a request with a deadline is kept only until then, so it reads expired after it.
  const cache = new WeakMap<UIMessage, { mapped: ChatViewMessage<UI>[]; key: unknown[]; until?: number }>();
  let aborted: string | undefined;
  let stopping = false;

  const view = (message: UIMessage, last?: Parameters<typeof fromUIMessage>[1]) => {
    const mapped = fromUIMessage(message, last, titles);
    const provided = providerExecuted(message);
    mapped.parts = mapped.parts.flatMap((part) => {
      if (part.type === "step" && part.step.kind === "tool") {
        const { call } = part.step;
        if (hidden.has(call.name)) return [];
        if (call.approval) approve(call, mapped);
        const scope = offered(call.name, provided.has(call.toolCallId))?.scopeText();
        if (scope) return [{ ...part, step: { ...part.step, alwaysScope: scope } }];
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
    return mapped as ChatViewMessage<UI>;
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
  // A piece with nothing to show is left out, unless it's the last and still has something to say.
  const split = (message: UIMessage, last?: Parameters<typeof fromUIMessage>[1], stopped = false) => {
    const split = splitSteering(message);
    const tail = split.pop() as UIMessage;
    if (split.length === 0) {
      const mapped = view(tail, last);
      if (stopped) mapped.status = "aborted";
      return [mapped];
    }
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

  return {
    setOptions(options) {
      if (
        !sameEntries(options.tools, current.tools, 3) ||
        !sameEntries(options.toolTitles, current.toolTitles, 1) ||
        options.approvals !== current.approvals
      )
        setOptions(options);
      else current = options;
    },
    read(chat) {
      const { messages, status, error } = chat;
      const running = isRunning(status);
      // A turn that started after the stop, from here or by the host, ends "Stopped".
      if (running && !stopping) aborted = undefined;
      const lastIndex = messages.length - 1;
      const mapped = messages.flatMap((message, index) => {
        if (index < lastIndex) return earlier(message);
        return split(message, { status, error }, !running && message.id === aborted);
      });
      watch(chat);
      return { messages: mapped, status, running };
    },
    actions(chat) {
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

      return {
        submit(draft) {
          aborted = undefined;
          const files = filesOf(draft);
          return chat.sendMessage(files ? { text: draft.text, files } : { text: draft.text });
        },
        async stop() {
          if (!isRunning(chat.status)) return chat.stop();
          stopping = true;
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
          return continues ? chat.sendMessage() : chat.regenerate({ messageId });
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
      };
    },
  };
}
