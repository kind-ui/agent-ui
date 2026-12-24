// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { UIMessage } from "ai";
import type { Approval, Thread, TokenUsage } from "../../types/index.js";
import { type ApprovalDecision, fromSdkApproval, toApprovalResponse } from "./approval.js";
import { approvalRulesFor, type ChatLike, fromUIMessage, summarizeTurn } from "./chat.js";
import type { ApprovalRules } from "./rules.js";
import { threadUsage } from "./summary.js";

/** A thread as your store lists it. Its `status` comes from its chat while that's open. */
export type StoredThread = Omit<Thread, "status" | "waitingSince"> & {
  /** The thread whose approval inbox should show this child's pending requests. */
  parentId?: string;
};

/**
 * Your chat store, over whatever keeps your chats: a file per chat, a database, Upstash's `createChatHistory`, or
 * Chat SDK's history. Rename, delete and search are offered only when it has them.
 */
export interface ChatStore<UI extends UIMessage = UIMessage> {
  /** Every thread, newest first, without its messages. */
  list(): Promise<readonly StoredThread[]>;
  /** A thread's messages, which its chat starts with. */
  load(id: string): Promise<readonly UI[]>;
  remove?(id: string): Promise<unknown>;
  rename?(id: string, title: string): Promise<unknown>;
  /** The threads whose title or messages match. */
  search?(query: string): Promise<readonly StoredThread[]>;
}

export interface ChatThreadsOptions<UI extends UIMessage, Chat> {
  store: ChatStore<UI>;
  /** Makes a thread's chat, as you make one chat: `new Chat({ id, messages, transport })`. */
  chat: (init: { id: string; messages: UI[] }) => Chat;
  /** The thread to open first. Without it, a new one. */
  initial?: string | undefined;
  /** A new thread's id. Defaults to `crypto.randomUUID()`. */
  newId?: (() => string) | undefined;
  /** The time in milliseconds, for `waitingSince`. Defaults to `Date.now`. */
  now?: (() => number) | undefined;
  /** Approval deadlines for a child chat. Defaults to its ChatConversation's policy, if that chat has a view. */
  approvals?: (chat: Chat) => ApprovalRules | undefined;
}

/** A Thread List row, with its open chat's tokens and cost for you to show; Thread List shows neither. */
export interface ChatThread extends Thread {
  parentId?: string;
  /** Every answer's tokens, from the `metadata` `usageMetadata` writes. */
  usage?: TokenUsage;
  /** What the chat cost in US dollars, once every answer was priced. */
  cost?: number;
}

/** Calls `changed` whenever the chat's status or messages change; returns the function that stops it. */
export type WatchChat<Chat> = (chat: Chat, changed: () => void) => () => void;

/** A chat's run as it is now. */
export type ChatRun<UI extends UIMessage = UIMessage> = Pick<ChatLike<UI>, "messages" | "status" | "error"> &
  Partial<Pick<ChatLike<UI>, "addToolApprovalResponse" | "sendMessage">>;

/** A pending approval in a child of the selected thread, with callbacks for Confirmation. */
export interface ChildThreadApproval {
  /** Stable across updates and unique even if different chats reuse an approval id. */
  key: string;
  thread: ChatThread;
  tool: string;
  input: unknown;
  approval: Approval;
  approve(decision?: { reason?: string }): Promise<void>;
  deny(decision?: { reason?: string }): Promise<void>;
}

export interface ChatThreadsState<Chat> {
  /** Thread List's rows: your store's, a new thread once it has messages, and each open chat's run and usage. */
  threads: ChatThread[];
  /** Pending requests from open direct children of `value`. Mount one Confirmation per request. */
  childApprovals: readonly ChildThreadApproval[];
  /** The open thread's id. */
  value: string;
  /** The open thread's chat. While its messages load, the chat shown before. */
  chat: Chat;
  /** The open thread's messages are loading. */
  loading: boolean;
  /** Why they didn't load. */
  error: Error | undefined;
  /** The store's list: Thread List's `status`. */
  status: "idle" | "loading" | "error";
  /** What Thread Search shows, with `search`. */
  query: string;
  results: ChatThread[];
  searchStatus: "idle" | "loading" | "error";
}

export interface ChatThreads<Chat> {
  /** The state now; the same object until something changes. */
  get(): ChatThreadsState<Chat>;
  /** The first listener starts reading the store and watching the chats; the last one leaving stops watching. */
  subscribe(listener: () => void): () => void;
  /** Opens a thread, loading its messages unless its chat is open. A run in the thread left keeps going. */
  open(id: string): Promise<void>;
  /** Opens a new thread. */
  create(): void;
  /** With your store's `rename`. */
  rename: ((id: string, title: string) => Promise<void>) | undefined;
  /** With your store's `remove`. Stops the thread's run first. */
  remove: ((id: string) => Promise<void>) | undefined;
  /** With your store's `search`: sets `query`, and `results` once the store answers. */
  search: ((query: string) => void) | undefined;
  /** Lists the threads again. Called when a run ends, so a title your server wrote shows. */
  refresh(): Promise<void>;
  /** Stops watching the chats for good, as the last `subscribe` ending does until the next. Runs keep going. */
  destroy(): void;
}

type Live = Pick<ChatThread, "status" | "waitingSince" | "summary" | "usage" | "cost">;
type Loose = Record<string, unknown>;

const failed = (chat: ChatRun): Live => ({
  status: "error",
  ...(chat.error?.message && { summary: chat.error.message }),
});
const running = (status: string) => status === "submitted" || status === "streaming";
const textOf = (message: UIMessage | undefined) =>
  message?.parts
    .map((part: Loose) => (part.type === "text" ? (part.text as string) : ""))
    .join(" ")
    .trim();
const toolOf = (part: Loose) =>
  typeof part.toolName === "string" ? part.toolName : String(part.type).replace(/^tool-/, "");

function pendingApprovals(chat: ChatRun, rules: ApprovalRules | undefined) {
  const last = chat.messages.at(-1);
  if (last?.role !== "assistant") return [];
  const counts = new Map<string, number>();
  for (const message of chat.messages) {
    for (const part of message.parts) {
      if ("toolCallId" in part && part.state === "approval-requested") {
        const id = part.approval.id;
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
  }
  const mapped = rules && fromUIMessage(last, { status: chat.status });
  return last.parts.flatMap((part) => {
    if (
      !("toolCallId" in part) ||
      part.state !== "approval-requested" ||
      part.approval.isAutomatic ||
      counts.get(part.approval.id) !== 1
    )
      return [];
    const approval = fromSdkApproval(part.approval);
    if (rules && mapped) {
      for (const entry of mapped.parts) {
        if (entry.type !== "step" || entry.step.kind !== "tool") continue;
        if (entry.step.call.toolCallId !== part.toolCallId) continue;
        const deadline = rules.expiresAt(entry.step.call, mapped);
        if (deadline !== undefined) {
          if (Date.parse(deadline) <= rules.now()) return [];
          approval.expiresAt = deadline;
        }
        break;
      }
    }
    return [
      {
        messageId: last.id,
        callId: part.toolCallId,
        tool: toolOf(part),
        input: part.input,
        approval,
        revision: JSON.stringify(part),
      },
    ];
  });
}

/** A chat's run and usage as its row shows them. */
function liveOf(chat: ChatRun, since: string | undefined, now: () => number): Live {
  return { ...runOf(chat, since, now), ...threadUsage(chat.messages) };
}

function runOf(chat: ChatRun, since: string | undefined, now: () => number): Live {
  const last = chat.messages.at(-1);
  if (!last) return running(chat.status) ? { status: "running" } : {};
  if (last.role !== "assistant") {
    if (running(chat.status)) return { status: "running" };
    return chat.status === "error" ? failed(chat) : {};
  }
  const summary = summarizeTurn(last, { status: chat.status });
  if (summary.status === "awaiting-input") {
    const asking = (last.parts as Loose[]).find((part) => part.state === "approval-requested");
    const waiting = asking ?? (last.parts as Loose[]).find((part) => part.state === "input-available");
    return {
      status: asking ? "awaiting-approval" : "awaiting-input",
      waitingSince: since ?? new Date(now()).toISOString(),
      ...(waiting && { summary: `\`${toolOf(waiting)}\`` }),
    };
  }
  if (summary.status === "running" || summary.status === "pending") return { status: "running" };
  if (summary.status === "error") return failed(chat);
  return { status: "complete" };
}

const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Threads over your chat store: a chat per thread you open, kept while you switch, so a run keeps going and its row
 * shows what it waits on. Each layer's `useChatThreads` (or `createChatThreads`) passes `watch`, and `read` where
 * its chat's fields aren't plain values.
 */
export function createChatThreads<UI extends UIMessage, Chat extends { stop(): unknown }>(
  options: ChatThreadsOptions<UI, Chat>,
  watch: WatchChat<Chat>,
  read: (chat: Chat) => ChatRun<UI> = (chat) => chat as unknown as ChatRun<UI>,
): ChatThreads<Chat> {
  const { store } = options;
  const now = options.now ?? Date.now;
  const newId = options.newId ?? (() => crypto.randomUUID());
  const listeners = new Set<() => void>();
  const chats = new Map<
    string,
    { chat: Chat; stop: () => void; watch: () => void; live: Live; ran: boolean }
  >();
  const unread = new Set<string>();
  const deciding = new Set<string>();
  const revisions = new WeakMap<ChildThreadApproval, string>();
  const rulesFor = (chat: Chat, run: ChatRun<UI>) =>
    options.approvals?.(chat) ?? (run.sendMessage && approvalRulesFor(run.sendMessage));
  // New threads, newest first, until the store lists them, with when each was made.
  const fresh: { id: string; at: string; title?: string }[] = [];
  let stored: StoredThread[] = [];
  let found: StoredThread[] = [];
  let rows = new Map<string, ChatThread>();
  let opening = 0;
  let searching = 0;
  let listing: Promise<void> | undefined;
  let again = false;
  let destroyed = false;

  const notify = () => {
    for (const listener of [...listeners]) listener();
  };
  const set = (next: Partial<ChatThreadsState<Chat>>) => {
    state = { ...state, ...next };
    notify();
  };

  // A row keeps its object while nothing in it changed, so a chunk in an open chat renders no row.
  const rowOf = (thread: StoredThread, next: Map<string, ChatThread>): ChatThread => {
    const open = chats.get(thread.id);
    const row: ChatThread = { ...thread };
    if (open?.live.status) {
      row.status = open.live.status;
      if (open.live.waitingSince) row.waitingSince = open.live.waitingSince;
      if (open.live.summary) row.summary = open.live.summary;
    }
    if (open?.live.usage) row.usage = open.live.usage;
    if (open?.live.cost !== undefined) row.cost = open.live.cost;
    if (unread.has(thread.id)) row.unread = true;
    const before = rows.get(thread.id);
    const kept = before && same(before, row) ? before : row;
    next.set(thread.id, kept);
    return kept;
  };

  const listed = (list: readonly StoredThread[], next: Map<string, ChatThread>) =>
    list.map((each) => rowOf(each, next));

  const childInbox = (threads: ChatThread[], parentId: string) => {
    const entries: ChildThreadApproval[] = [];
    for (const thread of threads) {
      if (thread.parentId !== parentId || thread.status !== "awaiting-approval") continue;
      const owner = chats.get(thread.id);
      if (!owner) continue;
      const chat = read(owner.chat);
      if (!chat.addToolApprovalResponse) continue;

      for (const request of pendingApprovals(chat, rulesFor(owner.chat, chat))) {
        const { messageId, callId, approval, tool, input, revision } = request;
        const key = JSON.stringify([thread.id, messageId, callId, approval.approvalId]);
        const decide = async (decision: ApprovalDecision) => {
          const current = read(owner.chat);
          if (
            destroyed ||
            state.value !== parentId ||
            chats.get(thread.id) !== owner ||
            !stored.some((row) => row.id === thread.id && row.parentId === parentId) ||
            !current.addToolApprovalResponse ||
            running(current.status) ||
            current.status === "error" ||
            !pendingApprovals(current, rulesFor(owner.chat, current)).some(
              (each) =>
                each.messageId === messageId &&
                each.callId === callId &&
                each.revision === revision &&
                each.approval.expiresAt === approval.expiresAt,
            )
          )
            throw new Error("This approval is no longer pending.");
          if (deciding.has(key)) throw new Error("This approval is already being answered.");
          deciding.add(key);
          try {
            await current.addToolApprovalResponse(toApprovalResponse(approval, decision));
          } finally {
            deciding.delete(key);
          }
        };
        const entry: ChildThreadApproval = {
          key,
          thread,
          tool,
          input,
          approval,
          approve: (decision) => decide({ ...decision, approved: true }),
          deny: (decision) => decide({ ...decision, approved: false }),
        };
        revisions.set(entry, revision);
        entries.push(entry);
      }
    }
    const before = state.childApprovals;
    const previous = new Map(before.map((entry) => [entry.key, entry]));
    const next = entries.map((entry) => {
      const old = previous.get(entry.key);
      return old && revisions.get(old) === revisions.get(entry) && same(entry, old) ? old : entry;
    });
    return next.length === before.length && next.every((entry, index) => entry === before[index])
      ? before
      : next;
  };

  const build = (parentId = state.value) => {
    const known = new Set(stored.map((thread) => thread.id));
    const local: StoredThread[] = [];
    for (const { id, at, title: renamed } of fresh) {
      const chat = chats.get(id)?.chat;
      const messages = chat ? read(chat).messages : [];
      if (known.has(id) || messages.length === 0) continue;
      const title = textOf(messages.find((message) => message.role === "user"));
      local.push({ id, title: renamed ?? (title || "New chat"), updatedAt: at });
    }
    const next = new Map<string, ChatThread>();
    const threads = listed([...local, ...stored], next);
    const results = listed(found, next);
    rows = next;
    const unchanged = (a: ChatThread[], b: ChatThread[]) =>
      a.length === b.length && a.every((row, index) => row === b[index]);
    return {
      threads: unchanged(threads, state.threads) ? state.threads : threads,
      childApprovals: childInbox(threads, parentId),
      results: unchanged(results, state.results) ? state.results : results,
    };
  };

  const redraw = () => {
    const next = build();
    if (
      next.threads !== state.threads ||
      next.results !== state.results ||
      next.childApprovals !== state.childApprovals
    )
      set(next);
  };

  const follow = (id: string, chat: Chat) => {
    const entry = { chat, stop: () => {}, watch: () => {}, live: {} as Live, ran: false };
    chats.set(id, entry);
    // A chunk's writes (its message, then the status) are read once, after them.
    let pending = false;
    const changed = () => {
      if (pending) return;
      pending = true;
      queueMicrotask(update);
    };
    const update = () => {
      pending = false;
      if (destroyed || chats.get(id) !== entry) return;
      const live = liveOf(read(chat), entry.live.waitingSince, now);
      const wasRunning = entry.ran;
      entry.ran = live.status === "running";
      // A run that ends, or starts waiting, in a thread the person isn't reading is new to them.
      if (id !== state.value && entry.live.status !== live.status && live.status !== "running" && live.status)
        unread.add(id);
      entry.live = live;
      if (wasRunning && !entry.ran) void refresh();
      redraw();
    };
    entry.live = liveOf(read(chat), undefined, now);
    entry.ran = entry.live.status === "running";
    entry.watch = () => {
      entry.stop = watch(chat, changed);
    };
    if (listeners.size > 0) entry.watch();
    return entry;
  };

  const unwatch = (entry: { stop: () => void }) => {
    entry.stop();
    entry.stop = () => {};
  };

  const make = (id: string, messages: UI[]) => follow(id, options.chat({ id, messages })).chat;

  async function refresh() {
    if (listing) {
      again = true;
      return listing;
    }
    if (state.threads.length === 0 && stored.length === 0) set({ status: "loading" });
    listing = store
      .list()
      .then(
        (list) => {
          stored = [...list];
          const known = new Set(stored.map((thread) => thread.id));
          for (let at = fresh.length - 1; at >= 0; at--)
            if (known.has(fresh[at]?.id as string)) fresh.splice(at, 1);
          if (!destroyed) set({ ...build(), status: "idle" });
        },
        () => {
          if (!destroyed) set({ status: "error" });
        },
      )
      .finally(() => {
        listing = undefined;
        if (again && !destroyed) {
          again = false;
          void refresh();
        }
      });
    return listing;
  }

  const stamp = () => new Date(now()).toISOString();
  const firstId = options.initial ?? newId();
  if (!options.initial) fresh.unshift({ id: firstId, at: stamp() });
  let state: ChatThreadsState<Chat> = {
    threads: [],
    childApprovals: [],
    value: firstId,
    // Made below, once `state` exists for a `watch` that reports at once.
    chat: undefined as unknown as Chat,
    loading: options.initial !== undefined,
    error: undefined,
    status: "loading",
    query: "",
    results: [],
    searchStatus: "idle",
  };
  state.chat = make(firstId, []);

  async function open(id: string) {
    const request = ++opening;
    unread.delete(id);
    const cached = chats.get(id);
    if (cached) {
      set({ value: id, chat: cached.chat, loading: false, error: undefined, ...build(id) });
      return;
    }
    set({ value: id, loading: true, error: undefined, ...build(id) });
    try {
      const messages = await store.load(id);
      // A later open, a remove or `destroy` makes this load stale, and its chat is never made.
      if (request !== opening || destroyed) return;
      set({ chat: make(id, [...messages]), loading: false, ...build() });
    } catch (error) {
      if (request === opening && !destroyed)
        set({ loading: false, error: error instanceof Error ? error : new Error(String(error)) });
    }
  }

  if (options.initial) {
    // The first chat is a stand-in until the thread's messages arrive.
    chats.delete(firstId);
  }
  let started = false;

  const rename = store.rename
    ? async (id: string, title: string) => {
        await store.rename?.(id, title);
        stored = stored.map((thread) => (thread.id === id ? { ...thread, title } : thread));
        for (const each of fresh) if (each.id === id) each.title = title;
        found = found.map((thread) => (thread.id === id ? { ...thread, title } : thread));
        redraw();
      }
    : undefined;

  const remove = store.remove
    ? async (id: string) => {
        await store.remove?.(id);
        const entry = chats.get(id);
        if (entry) {
          unwatch(entry);
          chats.delete(id);
          if (running(read(entry.chat).status)) void entry.chat.stop();
        }
        unread.delete(id);
        stored = stored.filter((thread) => thread.id !== id);
        found = found.filter((thread) => thread.id !== id);
        const at = fresh.findIndex((each) => each.id === id);
        if (at >= 0) fresh.splice(at, 1);
        if (state.value === id) create();
        else redraw();
      }
    : undefined;

  const search = store.search
    ? (query: string) => {
        const request = ++searching;
        if (query.trim() === "") {
          found = [];
          set({ query, searchStatus: "idle", ...build() });
          return;
        }
        set({ query, searchStatus: "loading" });
        store.search?.(query).then(
          (list) => {
            if (request !== searching || destroyed) return;
            found = [...list];
            set({ searchStatus: "idle", ...build() });
          },
          () => {
            if (request === searching && !destroyed) set({ searchStatus: "error" });
          },
        );
      }
    : undefined;

  function create() {
    // An empty new thread is reused rather than piling up.
    const empty = fresh.find((each) => {
      const chat = chats.get(each.id)?.chat;
      return chat && read(chat).messages.length === 0;
    })?.id;
    const id = empty ?? newId();
    opening++;
    if (!empty) {
      fresh.unshift({ id, at: stamp() });
      make(id, []);
    }
    set({ value: id, chat: chats.get(id)?.chat as Chat, loading: false, error: undefined, ...build(id) });
  }

  return {
    get: () => state,
    // The chats are watched, and the store first read, only while something listens, so making the threads during a
    // render does nothing, and a component that unmounts stops them.
    subscribe(listener) {
      if (listeners.size === 0 && !destroyed) {
        for (const entry of chats.values()) {
          entry.live = liveOf(read(entry.chat), entry.live.waitingSince, now);
          entry.ran = entry.live.status === "running";
          entry.watch();
        }
        if (!started) {
          started = true;
          if (options.initial) void open(options.initial);
          void refresh();
        } else redraw();
      }
      listeners.add(listener);
      return () => {
        if (!listeners.delete(listener) || listeners.size > 0) return;
        for (const entry of chats.values()) unwatch(entry);
      };
    },
    open,
    create,
    rename,
    remove,
    search,
    refresh,
    destroy() {
      destroyed = true;
      for (const entry of chats.values()) unwatch(entry);
      listeners.clear();
    },
  };
}
