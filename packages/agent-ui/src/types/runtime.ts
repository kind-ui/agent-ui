import type { Message } from "./message.js";
import type { StepGroupItem, Thread } from "./records.js";

/** What a backend can do beyond sending. Each `false` hides the control it would back. */
export interface BackendCapabilities {
  /** `setHistory`: edit, regenerate and the branch picker. */
  branches: boolean;
  regenerate: boolean;
  steer: boolean;
  reconnect: boolean;
  /** The media types it accepts, or `false` for none. */
  attachments: readonly string[] | false;
}

/** One message of a backend's history: its own message beside the mapped one. */
export interface BackendMessage<Native = unknown> {
  native: Native;
  message: Message;
}

export interface BackendSnapshot<Native = unknown> {
  /** The backend's linear history. */
  messages: readonly BackendMessage<Native>[];
  /**
   * The logical turn: `streaming` from a send until no request is in flight and none will follow on its own (an
   * automatic request after an approval answer counts as the same turn).
   */
  turn: "idle" | "submitted" | "streaming" | "error";
  error?: { message: string };
  /** How the last turn ended, when the backend knows. */
  ended?: "complete" | "cancelled" | "error" | "length" | "refusal";
  /** Only for backends that know their connection. */
  connection?: "online" | "reconnecting" | "offline";
}

/** A file that's already uploaded, sent by URL. */
export interface UploadedAttachment {
  url: string;
  mediaType: string;
  name: string;
}

/** A file to send: the `File` itself, or where an `AttachmentAdapter` uploaded it. */
export type RuntimeAttachment = { file: File } | UploadedAttachment;

/** What the person sends. */
export interface RuntimeDraft {
  text: string;
  attachments?: readonly RuntimeAttachment[];
}

/** A person's answer to an approval. `always` is Always allow, or Always deny when not `approved`. */
export interface RuntimeDecision {
  approved: boolean;
  reason?: string;
  always?: boolean;
}

/**
 * One conversation with one agent: a chat, a protocol session, or the host's own. `Native` is the backend's own
 * message, which the runtime hands back on a branch switch and stores. A missing method means its control isn't
 * offered.
 */
export interface ThreadBackend<Native = unknown> {
  readonly capabilities: BackendCapabilities;
  /**
   * What the backend has now: its linear history, mapped, and whether a turn is in flight. Hand back the same
   * `native` and `message` objects while a message is unchanged, so its row doesn't render again.
   */
  snapshot(): BackendSnapshot<Native>;
  /** Maps a stored message, for history and off-path branches. */
  toMessage(native: Native): Message;
  /** Called by the backend on every change; the runtime reads `snapshot()` again. */
  subscribe(listener: () => void): () => void;
  /** Makes `path` the backend's history before the next send. Absent: no branches. */
  setHistory?(path: readonly Native[]): void;
  send(draft: RuntimeDraft): Promise<void>;
  regenerate?(): Promise<void>;
  /** Continues the last turn after an approval or a tool output, without a new message. */
  resumeTurn?(): Promise<void>;
  stop(): Promise<void>;
  /** Reattaches to a turn still running on the server. */
  reconnect?(): Promise<void>;
  respond(approvalId: string, decision: RuntimeDecision): Promise<void>;
  steer?(draft: RuntimeDraft): Promise<void>;
  dispose?(): void;
}

/** Where a run is. A stop, then a failure, win over a request still open. */
export type RunStatus = "running" | "awaiting-approval" | "complete" | "error" | "cancelled";

/** One piece of work in a thread, from a send until the turn is idle with nothing waiting on the person. */
export interface RunState {
  id: string;
  threadId: string;
  status: RunStatus;
  /** ISO 8601, the runtime's clock at send. */
  startedAt: string;
  endedAt?: string;
  /** ISO 8601: the last backend change, for "No update for 2 min". */
  lastActivityAt: string;
  error?: { message: string };
  /** The run's steps in order, for Step Group and the thread row's summary. */
  steps: readonly StepGroupItem[];
  /** The run's assistant message ids, so a row can find its run. */
  messageIds: readonly string[];
}

/** A thread's whole message tree, branches included, parents before children. */
export interface StoredTree<Native = unknown> {
  head: string | null;
  nodes: { id: string; parentId: string | null; native: Native }[];
}

/** The host's thread list. A missing method hides its action. */
export interface ThreadListAdapter {
  list(options: {
    cursor?: string;
    view: "active" | "archived";
  }): Promise<{ threads: Thread[]; cursor?: string }>;
  create?(): Promise<Thread>;
  rename?(id: string, title: string): Promise<void>;
  archive?(id: string): Promise<void>;
  unarchive?(id: string): Promise<void>;
  delete?(id: string): Promise<void>;
}

/** Where a thread's tree is kept. */
export interface HistoryAdapter<Native = unknown> {
  load(threadId: string): Promise<StoredTree<Native> | null>;
  save(threadId: string, tree: StoredTree<Native>): Promise<void>;
}

/** Uploads files as they're added, so a send carries URLs. */
export interface AttachmentAdapter {
  /** As File Input's `accept`. */
  accept: string;
  upload(
    file: File,
    options: { signal: AbortSignal; progress(value: number): void },
  ): Promise<UploadedAttachment>;
}
