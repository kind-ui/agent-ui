// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { ChatStatus, FileUIPart, UIMessage } from "ai";
import type { Approval, Message, Part, ToolCall } from "../../types/index.js";
import { toApprovalResponse } from "./approval.js";
import { fromUIMessagePart, type ToolTitles, type UIPart } from "./parts.js";
import type { ApprovalRules } from "./rules.js";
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
}

/** How the chat view shows one tool. Each layer's renderers add keys of their own. */
export interface ToolView<UI extends UIMessage = UIMessage, Name extends ToolName<UI> = ToolName<UI>> {
  /** The call in words, like "Read `sign-in.ts`", code in backticks. It wins over `toolTitles` and the part's `title`. */
  heading?: string | ((call: ToolHeadingProps<UI, Name>) => string);
  /** Leaves the call out of the messages, for internal tools. */
  hidden?: boolean;
  /**
   * Offers Always allow on the tool's approvals, with `approvals`. Set it only for tools the server lists in
   * `toolApprovalWithRules`'s `alwaysAllowable`, which decides.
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
  /** Approves the call and, with `approvals`, records a rule so the server approves the tool's next calls. */
  alwaysAllow(approval: Approval, decision?: ChatDecision): Promise<void>;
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

const hasToolResult = (part: UIPart) =>
  "toolCallId" in part &&
  ((part as ToolPart).approval?.approved !== undefined ||
    part.state === "approval-responded" ||
    part.state === "output-available" ||
    part.state === "output-error");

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
  const cache = new WeakMap<UIMessage, { mapped: ChatViewMessage<UI>; key: unknown[]; until?: number }>();
  let aborted: string | undefined;
  let stopping = false;

  const view = (message: UIMessage, last?: Parameters<typeof fromUIMessage>[1]) => {
    const mapped = fromUIMessage(message, last, titles);
    mapped.parts = mapped.parts.flatMap((part) => {
      if (part.type === "step" && part.step.kind === "tool") {
        const { call } = part.step;
        if (hidden.has(call.name)) return [];
        if (call.approval) approve(call, mapped);
        const scope = offered(call.name)?.scopeText();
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
    } else if (approval.decision?.approved && approvals) {
      const scope = approvals.allowedIn(approval.approvalId);
      if (scope)
        approval.decision = { ...approval.decision, always: true, scope: approvals.scopeText(scope) };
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

  const offered = (name: string) =>
    current.approvals && (current.tools as Record<string, ToolView> | undefined)?.[name]?.always
      ? current.approvals
      : undefined;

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
    const mapped = view(message);
    const until = mapped.parts.flatMap((part) => {
      const approval =
        part.type === "step" && part.step.kind === "tool" ? part.step.call.approval : undefined;
      return approval?.state === "requested" && approval.expiresAt ? [Date.parse(approval.expiresAt)] : [];
    });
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
      const mapped = messages.map((message, index) => {
        if (index < lastIndex) return earlier(message);
        const mapped = view(message, { status, error });
        if (!running && message.id === aborted) mapped.status = "aborted";
        return mapped;
      });
      watch(chat);
      return { messages: mapped, status, running };
    },
    actions(chat) {
      const answer = (approval: Approval, approved: boolean, decision?: ChatDecision) => {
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
      const toolOf = (approvalId: string) => {
        for (const message of chat.messages) {
          for (const part of message.parts as UIPart[]) {
            if ((part as ToolPart).approval?.id !== approvalId) continue;
            const { type } = part as ToolPart & { type: string; toolName?: string };
            return type === "dynamic-tool"
              ? (part as { toolName: string }).toolName
              : type.slice("tool-".length);
          }
        }
        return undefined;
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
        retry(messageId) {
          aborted = undefined;
          const message = chat.messages.find((candidate) => candidate.id === messageId);
          const continues = message?.role === "assistant" && message.parts.some(hasToolResult);
          return continues ? chat.sendMessage() : chat.regenerate({ messageId });
        },
        approve: (approval, decision) => answer(approval, true, decision),
        deny: (approval, decision) => answer(approval, false, decision),
        alwaysAllow(approval, decision) {
          const name = toolOf(approval.approvalId);
          if (name) offered(name)?.allow(name, chat.id, approval.approvalId);
          return answer(approval, true, decision);
        },
      };
    },
  };
}
