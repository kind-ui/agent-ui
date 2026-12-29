import type {
  RequestPermissionRequest,
  SessionNotification,
  Stream,
  ToolCallUpdate,
} from "@agentclientprotocol/sdk/unstable";
import { RequestError } from "@agentclientprotocol/sdk/unstable";
import type { PlanItem } from "../types/records.js";
import type { StepStatus } from "../types/step.js";
import { type AcpBackendOptions, createAcpBackend } from "./acp.js";
import { foldApprovals } from "./fold-approvals.js";

type TextPart =
  | { type: "text"; text: string; state: "streaming" | "done" }
  | {
      type: "reasoning";
      text: string;
      state: "streaming" | "done";
    };
type SubagentData = {
  id: string;
  label?: string;
  description?: string;
  /** What the session last asked the subagent, from their session messages. */
  task?: string;
  result?: string;
  status: StepStatus;
};
type TerminalData = {
  terminalId: string;
  toolCallId: string;
  title: string;
  status: StepStatus;
  output?: string;
  exitCode?: number;
};
/** Data renderer inputs for an ACP conversation. */
export type AcpDataTypes = {
  /** A plan's entries, or its text when the agent writes the plan as Markdown. */
  plan: { items: PlanItem[]; markdown?: string };
  terminal: TerminalData;
  subagent: SubagentData;
};
type DataPart = {
  [Name in keyof AcpDataTypes]: { type: `data-${Name}`; id: string; data: AcpDataTypes[Name] };
}[keyof AcpDataTypes];
type ToolPart = {
  type: "dynamic-tool";
  toolCallId: string;
  toolName: string;
  title: string;
  input: unknown;
  providerExecuted: true;
} & (
  | { state: "input-available" }
  | { state: "approval-requested"; approval: { id: string } }
  | { state: "approval-responded"; approval: { id: string; approved: boolean } }
  | { state: "output-denied"; approval: { id: string; approved: false } }
  | { state: "output-error"; errorText: string; approval?: { id: string; approved: true } }
  | { state: "output-available"; output: unknown; approval?: { id: string; approved: true } }
);
type Permission = { id: string; approved?: boolean };
type AcpPart = TextPart | DataPart | ToolPart;

export interface AcpChatMessage {
  id: string;
  role: "user" | "assistant";
  parts: AcpPart[];
}

export interface AcpChatOptions {
  /** Absolute directory selected by the host, not by the model or the browser. */
  cwd: string;
  /** ID the UI uses for the thread. Defaults to a randomly generated ID. */
  id?: string;
  /** MCP servers each new session connects to. Defaults to none. */
  mcpServers?: Parameters<ReturnType<typeof createAcpBackend>["open"]>[0]["mcpServers"];
  /** Host-owned terminal operations. Without them the agent is told the client can't run terminals. */
  terminal?: AcpBackendOptions["terminal"];
  /** Reads terminal output from the host that owns the terminal. */
  terminalOutput?(terminalId: string): { output: string; exitCode?: number };
}

const planStatus = {
  pending: "pending",
  in_progress: "running",
  completed: "complete",
} as const;
const toolKey = (sessionId: string, id: string) => JSON.stringify([sessionId, id]);

/** An ACP agent as a chat for `ChatConversation` and `ChatComposer`, or `bindChat` on Web Components. */
export interface AcpChat {
  readonly id: string;
  readonly messages: AcpChatMessage[];
  readonly status: "ready" | "submitted" | "streaming" | "error";
  readonly error: Error | undefined;
  /** The agent refused a prompt until the person signs in. The prompt isn't sent again after signing in. */
  readonly authRequired: boolean;
  /** The sign-in methods the agent offers over ACP. */
  readonly authMethods: readonly { id: string; name: string; description?: string }[];
  /** Asks the agent to run a sign-in method from `authMethods`. Rejects when it fails. */
  authenticate(methodId: string): Promise<void>;
  /** Calls `listener` after every change to what the chat reads. Returns a function that stops it. */
  subscribe(listener: () => void): () => void;
  /**
   * Sends a prompt, or with `messageId` edits that earlier prompt onto a new session: a new one for the first prompt,
   * else a fork at the agent's cursor. Text only.
   */
  sendMessage(message?: {
    text: string;
    messageId?: string;
    files?: FileList | readonly unknown[];
  }): Promise<void>;
  /** Asks again in a new session, as editing the prompt before the answer does. */
  regenerate(options?: { messageId?: string }): Promise<void>;
  /** Cancels the running turn and waits for it to finish. */
  stop(): Promise<void>;
  /** Switches to a branch whose last message is still the head of its session. */
  setMessages(messages: AcpChatMessage[]): void;
  clearError(): void;
  /** Answers a permission request: Allow picks a one-time approval, Deny a rejection. */
  addToolApprovalResponse(response: { id: string; approved: boolean }): void;
  /**
   * Reads a terminal's output again through `terminalOutput`. Call it when a terminal your `terminal` handlers own
   * writes output or exits.
   */
  terminalChanged(terminalId: string): void;
  /** Closes the connection. Pending requests reject. */
  close(): void;
}

/** Adapts a connection to the chat contract shared by all five ChatConversation bindings. */
export function createAcpChat(stream: Stream, options: AcpChatOptions): AcpChat {
  const listeners = new Set<() => void>();
  const sessions = new Map<string, string>();
  const heads = new Map<string, string>();
  const forks = new Map<
    string,
    { sessionId: string; before: string | undefined; after: string | undefined }
  >();
  const finalMessages = new Map<string, string>();
  const permissions = new Map<string, (approved: boolean) => void>();
  const approvals = new Map<string, Permission>();
  const tools = new Map<string, ToolCallUpdate>();
  const children = new Map<string, Map<string, SubagentData>>();
  const terminals = new Map<string, TerminalData>();
  // Messages between the session and its subagents, by message id.
  const notes = new Map<string, { sender?: string | null; recipient?: string | null; text: string }>();
  let messages: AcpChatMessage[] = [];
  let status: "ready" | "submitted" | "streaming" | "error" = "ready";
  let error: Error | undefined;
  let authMethods: readonly { id: string; name: string; description?: string }[] = [];
  let authRequired = false;
  let active: string | undefined;
  let turn:
    | { answer: string; echoes: Map<string, string>; childText: Map<string, string>; finalMessage?: string }
    | undefined;
  let submission: { cancelled: boolean; done: Promise<void> } | undefined;
  let closed = false;
  const changed = () => {
    for (const listener of listeners) listener();
  };
  const parts = (update: (previous: AcpPart[]) => AcpPart[]) => {
    const last = messages.at(-1);
    if (!turn || last?.id !== turn.answer) return;
    messages = [...messages.slice(0, -1), { ...last, parts: update(last.parts) }];
    changed();
  };
  const put = (next: DataPart | ToolPart) => {
    const key = "toolCallId" in next ? next.toolCallId : next.id;
    parts((previous) => {
      const index = previous.findIndex(
        (part) =>
          part.type === next.type &&
          ("toolCallId" in part ? part.toolCallId === key : "id" in part && part.id === key),
      );
      if (index < 0) return [...previous, next];
      return previous.with(index, next);
    });
  };
  const toolPart = (call: ToolCallUpdate, key: string) => {
    const files = call.content?.flatMap((content) =>
      content.type === "diff"
        ? [{ path: content.path, before: content.oldText ?? "", after: content.newText }]
        : [],
    );
    const base = {
      type: "dynamic-tool",
      providerExecuted: true,
      toolCallId: key,
      toolName: files?.length ? "acpDiff" : (call.name ?? call.kind ?? "tool"),
      title: call.title ?? call.name ?? "Tool",
      input: files?.length ? { files } : call.rawInput,
    } as const;
    return { base, files };
  };
  const putTool = (call: ToolCallUpdate, key: string) => {
    const { base, files } = toolPart(call, key);
    const permission = approvals.get(key);
    const records = permission ? [base, permission] : [base];
    const [folded] = foldApprovals(records, {
      callKey: (item) => ("toolCallId" in item ? item.toolCallId : undefined),
      approvalKey: (item) => ("id" in item ? item.id : undefined),
    });
    const approval = folded?.approval;
    const decision = approval && "id" in approval ? approval : undefined;
    if (decision) {
      if (decision.approved === undefined)
        return put({ ...base, state: "approval-requested", approval: { id: decision.id } });
      if (!decision.approved)
        return put({ ...base, state: "output-denied", approval: { id: decision.id, approved: false } });
    }
    const accepted = decision ? { id: decision.id, approved: true as const } : undefined;
    if (call.status === "completed") {
      put({
        ...base,
        state: "output-available",
        output: files?.length ? { files } : (call.rawOutput ?? call.content),
        ...(accepted && { approval: accepted }),
      });
    } else if (call.status === "failed") {
      put({
        ...base,
        state: "output-error",
        errorText: typeof call.rawOutput === "string" ? call.rawOutput : "Tool failed",
        ...(accepted && { approval: accepted }),
      });
    } else {
      put(
        accepted
          ? { ...base, state: "approval-responded", approval: accepted }
          : { ...base, state: "input-available" },
      );
    }
  };
  const terminalChanged = (id: string) => {
    const terminal = terminals.get(id);
    if (terminal && turn) {
      put({
        type: "data-terminal",
        id,
        data: { ...terminal, ...options.terminalOutput?.(id) },
      });
    }
  };
  const planKey = (sessionId: string, plan: string) =>
    sessionId === active ? plan : JSON.stringify([sessionId, plan]);
  function onUpdate({ sessionId, update }: SessionNotification) {
    if (!turn || !active) return;
    const owned = children.get(active);
    if (sessionId !== active && !owned?.has(sessionId)) return;
    switch (update.sessionUpdate) {
      case "user_message_chunk":
        if (sessionId === active && update.messageId && update.content.type === "text") {
          const previous = turn.echoes.get(update.messageId) ?? "";
          turn.echoes.set(update.messageId, previous + update.content.text);
        }
        break;
      case "agent_message_chunk":
      case "agent_thought_chunk": {
        if (sessionId === active) {
          if (update.sessionUpdate === "agent_message_chunk" && update.messageId)
            turn.finalMessage = update.messageId;
          else delete turn.finalMessage;
        }
        if (update.content.type !== "text") return;
        const { text } = update.content;
        const child = owned?.get(sessionId);
        if (child) {
          if (update.sessionUpdate === "agent_message_chunk") {
            const result = (turn.childText.get(sessionId) ?? "") + text;
            turn.childText.set(sessionId, result);
            put({ type: "data-subagent", id: sessionId, data: { ...child, result } });
          }
          return;
        }
        const type = update.sessionUpdate === "agent_message_chunk" ? "text" : "reasoning";
        parts((previous) => {
          const last = previous.at(-1);
          return last?.type === type
            ? [...previous.slice(0, -1), { ...last, text: last.text + text }]
            : [...previous, { type, text, state: "streaming" }];
        });
        break;
      }
      case "plan":
      case "plan_update": {
        const plan = update.sessionUpdate === "plan" ? undefined : update.plan;
        const entries =
          update.sessionUpdate === "plan" ? update.entries : plan?.type === "items" ? plan.entries : [];
        const data: AcpDataTypes["plan"] = {
          items: entries.map((entry, index) => ({
            id: String(index),
            title: entry.content,
            status: planStatus[entry.status],
          })),
          ...(plan?.type === "markdown" && { markdown: plan.content }),
        };
        put({ type: "data-plan", id: planKey(sessionId, plan ? `plan:${plan.planId}` : "plan"), data });
        break;
      }
      case "plan_removed": {
        const id = planKey(sessionId, `plan:${update.planId}`);
        const shown = (part: AcpPart) => part.type === "data-plan" && part.id === id;
        if (messages.at(-1)?.parts.some(shown)) parts((previous) => previous.filter((part) => !shown(part)));
        break;
      }
      case "tool_call":
      case "tool_call_update": {
        if (sessionId === active) delete turn.finalMessage;
        const key = toolKey(sessionId, update.toolCallId);
        const previous = tools.get(key);
        const call = { ...previous, ...update };
        tools.set(key, call);
        putTool(call, key);
        for (const content of call.content ?? []) {
          if (content.type !== "terminal") continue;
          terminals.set(content.terminalId, {
            terminalId: content.terminalId,
            toolCallId: key,
            title: call.title ?? call.name ?? "Tool",
            status: call.status === "completed" ? "complete" : call.status === "failed" ? "error" : "running",
          });
          terminalChanged(content.terminalId);
        }
        break;
      }
      case "session_message":
      case "session_message_chunk": {
        if (sessionId !== active) break;
        const note = notes.get(update.messageId) ?? { text: "" };
        const text = (content: { type: string; text?: string }) =>
          content.type === "text" ? (content.text ?? "") : "";
        if (update.sessionUpdate === "session_message_chunk") note.text += text(update.content);
        else {
          if (update.senderSessionId !== undefined) note.sender = update.senderSessionId;
          if (update.recipientSessionId !== undefined) note.recipient = update.recipientSessionId;
          if (update.content !== undefined) note.text = (update.content ?? []).map(text).join("");
        }
        notes.set(update.messageId, note);
        const childId = owned?.has(note.recipient ?? "") ? note.recipient : note.sender;
        const child = childId && owned?.get(childId);
        if (!childId || !child) break;
        const next = { ...child, [childId === note.recipient ? "task" : "result"]: note.text };
        owned?.set(childId, next);
        if (childId === note.sender) turn.childText.set(childId, note.text);
        put({ type: "data-subagent", id: childId, data: next });
        break;
      }
      case "subagent_update": {
        const child = owned?.get(update.sessionId);
        const next: SubagentData = { ...child, id: update.sessionId, status: child?.status ?? "pending" };
        if (update.title === null) delete next.label;
        else if (update.title !== undefined) next.label = update.title;
        if (update.description === null) delete next.description;
        else if (update.description !== undefined) next.description = update.description;
        if (update.state !== undefined) {
          switch (update.state?.state) {
            case "idle":
              next.status = "complete";
              break;
            case "requires_action":
              next.status = "awaiting-input";
              break;
            case "running":
              next.status = "running";
              break;
            default:
              next.status = "pending";
          }
        }
        const result = turn.childText.get(update.sessionId);
        if (owned) owned.set(update.sessionId, next);
        else children.set(active, new Map([[update.sessionId, next]]));
        put({ type: "data-subagent", id: update.sessionId, data: { ...next, ...(result && { result }) } });
        break;
      }
    }
  }
  function onPermission(
    { sessionId, options: choices, toolCall }: RequestPermissionRequest,
    signal: AbortSignal,
  ) {
    const id = toolKey(sessionId, toolCall.toolCallId);
    if (
      !turn ||
      !active ||
      (sessionId !== active && !children.get(active)?.has(sessionId)) ||
      permissions.has(id)
    )
      return;
    const call = { ...tools.get(id), ...toolCall };
    tools.set(id, call);
    const offered = (...kinds: string[]) =>
      kinds.map((kind) => choices.find((option) => option.kind === kind)).find(Boolean)?.optionId;
    const reject = offered("reject_once", "reject_always");
    // Allow selects only a one-time approval, so a request without one is declined rather than shown.
    if (!offered("allow_once")) {
      approvals.delete(id);
      put({
        ...toolPart(call, id).base,
        state: "output-error",
        errorText: "The agent offered no one-time approval",
      });
      return reject;
    }
    const { promise, resolve } = Promise.withResolvers<string | undefined>();
    const abort = () => {
      if (permissions.delete(id)) {
        approvals.delete(id);
        put({
          ...toolPart(tools.get(id) ?? call, id).base,
          state: "output-error",
          errorText: "Permission cancelled",
        });
      }
      resolve(undefined);
    };
    permissions.set(id, (approved) => {
      permissions.delete(id);
      approvals.set(id, { id, approved });
      putTool(tools.get(id) ?? call, id);
      resolve(approved ? offered("allow_once") : reject);
    });
    signal.addEventListener("abort", abort, { once: true });
    approvals.set(id, { id });
    putTool(call, id);
    return promise.finally(() => {
      signal.removeEventListener("abort", abort);
      permissions.delete(id);
    });
  }
  const backend = createAcpBackend(stream, {
    onUpdate,
    onPermission,
    ...(options.terminal && { terminal: options.terminal }),
  });
  const id = options.id ?? crypto.randomUUID();
  const openSession = async () =>
    (await backend.open({ cwd: options.cwd, mcpServers: options.mcpServers ?? [] })).sessionId;

  async function sendMessage(message?: {
    text: string;
    messageId?: string;
    files?: FileList | readonly unknown[];
  }) {
    if (closed) throw new Error("ACP chat is closed");
    if (authRequired) throw new Error("Authentication required");
    if (!message || message.files?.length)
      throw new Error("ACP chat requires a text prompt without attachments");
    if (status === "submitted" || status === "streaming") throw new Error("ACP chat is already running");
    const index =
      message.messageId === undefined
        ? messages.length
        : messages.findIndex((row) => row.id === message.messageId);
    if (index < 0 || (index < messages.length && messages[index]?.role !== "user"))
      throw new Error("ACP edit needs an existing user message");
    const original = messages[index];
    const previousMessages = messages;
    const previousSession = active;
    const previousHead = active === undefined ? undefined : heads.get(active);
    const { promise: done, resolve: finish } = Promise.withResolvers<void>();
    const pending = { cancelled: false, done };
    submission = pending;
    status = "submitted";
    error = undefined;
    try {
      changed();
      const initialized = await backend.initialize();
      authMethods = (initialized.authMethods ?? []).flatMap((method) =>
        "type" in method && method.type === "terminal"
          ? []
          : [
              {
                id: method.id,
                name: method.name,
                ...(method.description ? { description: method.description } : {}),
              },
            ],
      );
      if (pending.cancelled) return;
      if (original) {
        const answer = messages[index + 1];
        const point = answer && forks.get(answer.id);
        const cursor =
          (point?.before && backend.forkCursor(point.sessionId, point.before, "before", "user_message")) ||
          (point?.after && backend.forkCursor(point.sessionId, point.after, "after", "agent_message"));
        if (point && cursor) active = (await backend.fork(point.sessionId, cursor)).sessionId;
        // Nothing comes before the first prompt, so a new session is an exact fork there.
        else if (index === 0) active = await openSession();
        else throw new Error("The ACP agent did not provide a fork point for this message");
      } else if (!active) {
        active = await openSession();
      }
      if (pending.cancelled) {
        if (original) active = previousSession;
        return;
      }
      tools.clear();
      approvals.clear();
      terminals.clear();
      const user: AcpChatMessage =
        original?.parts[0]?.type === "text" && original.parts[0].text === message.text
          ? original
          : {
              id: original?.id ?? crypto.randomUUID(),
              role: "user",
              parts: [{ type: "text", text: message.text, state: "done" }],
            };
      const answer = crypto.randomUUID();
      turn = { answer, echoes: new Map(), childText: new Map() };
      messages = [...messages.slice(0, index), user, { id: answer, role: "assistant", parts: [] }];
      sessions.set(answer, active);
      heads.set(active, answer);
      const response = backend.prompt(active, [{ type: "text", text: message.text }]);
      status = "streaming";
      changed();
      const { stopReason } = await response;
      parts((previous) =>
        previous.map((part) =>
          part.type === "text" || part.type === "reasoning" ? { ...part, state: "done" } : part,
        ),
      );
      const echoed = [...turn.echoes].filter(([, text]) => text === message.text);
      const before = echoed.length === 1 ? echoed[0]?.[0] : undefined;
      const previousAnswer = previousMessages.at(-1)?.id;
      const after =
        !original && previousSession === active && previousAnswer
          ? finalMessages.get(previousAnswer)
          : undefined;
      if (before || after) forks.set(answer, { sessionId: active, before, after });
      if (stopReason === "end_turn" && turn.finalMessage) finalMessages.set(answer, turn.finalMessage);
      status = "ready";
    } catch (failure) {
      status = "error";
      error = failure instanceof Error ? failure : new Error(String(failure));
      if (failure instanceof RequestError && failure.code === -32000) {
        authRequired = true;
        if (turn && active && messages.at(-1)?.parts.length === 0) {
          sessions.delete(turn.answer);
          heads.delete(active);
          active = previousSession ?? (original ? undefined : active);
          if (previousSession && previousHead) heads.set(previousSession, previousHead);
          messages = previousMessages;
        }
      }
      throw error;
    } finally {
      turn = undefined;
      submission = undefined;
      if (pending.cancelled && status === "submitted") status = "ready";
      finish();
      changed();
    }
  }

  return {
    id,
    get messages() {
      return messages;
    },
    get status() {
      return status;
    },
    get error() {
      return error;
    },
    get authRequired() {
      return authRequired;
    },
    get authMethods() {
      return authMethods;
    },
    async authenticate(methodId: string) {
      if (!authRequired || closed || status === "submitted")
        throw new Error("ACP chat is not waiting for sign-in");
      if (!authMethods.some(({ id }) => id === methodId))
        throw new Error("This sign-in method is not offered over ACP");
      status = "submitted";
      changed();
      try {
        await backend.authenticate(methodId);
        authRequired = false;
        error = undefined;
        status = "ready";
      } catch (failure) {
        error = failure instanceof Error ? failure : new Error(String(failure));
        status = "error";
        throw error;
      } finally {
        changed();
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    sendMessage,
    terminalChanged,
    async regenerate({ messageId }: { messageId?: string } = {}) {
      const index =
        messageId === undefined ? messages.length - 1 : messages.findIndex((row) => row.id === messageId);
      const user = messages[index - 1];
      if (messages[index]?.role !== "assistant" || user?.role !== "user")
        throw new Error("No ACP answer to regenerate");
      const text = user.parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("");
      await sendMessage({ text, messageId: user.id });
    },
    async stop() {
      const pending = submission;
      if (!pending) return;
      pending.cancelled = true;
      try {
        if (active && turn) await backend.cancel(active);
      } finally {
        await pending.done;
      }
    },
    setMessages(next: AcpChatMessage[]) {
      if (status === "submitted" || status === "streaming")
        throw new Error("Cannot switch an active ACP branch");
      const tail = next.at(-1);
      const sessionId = tail && sessions.get(tail.id);
      if (!sessionId) throw new Error("No ACP session for this branch");
      if (heads.get(sessionId) !== tail.id) throw new Error("ACP branch is not at the session head");
      active = sessionId;
      messages = next;
      changed();
    },
    clearError() {
      if (status !== "error" || authRequired) return;
      error = undefined;
      status = "ready";
      changed();
    },
    addToolApprovalResponse({ id, approved }: { id: string; approved: boolean }) {
      const choose = permissions.get(id);
      if (!choose) throw new Error("The ACP permission request is no longer pending");
      choose(approved);
    },
    close() {
      closed = true;
      backend.close();
    },
  };
}
