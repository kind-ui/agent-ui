// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { ChatStatus, UIMessage } from "ai";
import type { Message, StepGroupItem, StepStatus, TokenUsage } from "../../types/index.js";

/** How a tool's calls read in a turn's summary line: `{ live: "Reading", done: "Read", one: "file", many: "files" }`. */
export interface ToolSummary {
  live: string;
  done: string;
  one: string;
  many: string;
  /** What a call acts on, like its file or command, which the line names in code: "Read `auth.ts`". */
  target?: (input: never) => string | undefined;
}

/** A turn in numbers, from its parts and `metadata`: what Step Group, Status and Context Meter show. */
export interface TurnSummary {
  /** The turn's status: its most urgent call's, and `running` while it streams. */
  status: StepStatus;
  /** Step Group's items: every tool call, in order, its `kind` the tool's name. */
  items: StepGroupItem[];
  /** How many model steps the turn took: its `step-start` parts. */
  steps: number;
  /** Calls waiting on the person: an open approval, or a client tool's output once the turn has ended. */
  needsYou: number;
  /** From `metadata.createdAt` to `metadata.finishedAt`, or `now` while running. Absent without them. */
  durationSeconds?: number;
  /** The turn's tokens in Context Meter's shape: `usageMetadata`'s `runs` summed, else `totalUsage` or `usage`. */
  usage?: TokenUsage;
  /** What the turn cost in US dollars, once `usageMetadata` priced every step of it. */
  cost?: number;
  /** Step Group's `kinds`, by tool name, from each tool's `summary`. Only the chat view sets it. */
  kinds?: Record<string, ToolSummary>;
}

export interface SummarizeOptions {
  /** The chat's status, when the message is its last: the turn runs while it's `submitted` or `streaming`. */
  status?: ChatStatus | undefined;
  /** The person stopped the turn, so a call it left unfinished never finishes. */
  stopped?: boolean | undefined;
  /** The time, in milliseconds, that a running turn's elapsed time counts to. */
  now?: number | undefined;
  /** The summary you hold, returned as it is when nothing in it changed. */
  previous?: TurnSummary | undefined;
}

type Loose = Record<string, unknown>;
const record = (value: unknown): Loose =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Loose) : {};
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
const time = (value: unknown) =>
  typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : Number.NaN;

const URGENCY: readonly StepStatus[] = ["awaiting-input", "error", "running", "pending", "cancelled"];

/** The AI SDK's `LanguageModelUsage` in Context Meter's shape, or `undefined` without a count. */
export function usageOf(value: unknown): TokenUsage | undefined {
  const usage = record(value);
  const entries = {
    input: count(usage.inputTokens),
    output: count(usage.outputTokens),
    reasoning: count(record(usage.outputTokenDetails).reasoningTokens ?? usage.reasoningTokens),
    cached: count(record(usage.inputTokenDetails).cacheReadTokens ?? usage.cachedInputTokens),
  };
  const found = Object.entries(entries).filter(([, value]) => value !== undefined);
  return found.length > 0 ? (Object.fromEntries(found) as TokenUsage) : undefined;
}

const sumUsage = (a: TokenUsage, b: TokenUsage): TokenUsage => {
  const total: TokenUsage = { ...a };
  for (const key of ["input", "output", "reasoning", "cached"] as const) {
    if (b[key] !== undefined) total[key] = (total[key] ?? 0) + b[key];
  }
  return total;
};

/** A turn's tokens and cost from its `metadata`: `usageMetadata`'s `runs` summed, else `totalUsage` or `usage`. */
export function turnUsage(metadata: unknown): { usage?: TokenUsage; cost?: number } {
  const { runs, totalUsage, usage } = record(metadata);
  const each = Object.values(record(runs)).map(record);
  if (each.length === 0) {
    const found = usageOf(totalUsage ?? usage);
    return found ? { usage: found } : {};
  }
  let tokens: TokenUsage | undefined;
  let cost: number | undefined = 0;
  for (const run of each) {
    const found = usageOf(run.usage);
    if (found) tokens = tokens ? sumUsage(tokens, found) : found;
    // A run some step of which wasn't priced makes the turn's cost unknown.
    cost = cost !== undefined && count(run.cost) !== undefined ? cost + (run.cost as number) : undefined;
  }
  return { ...(tokens && { usage: tokens }), ...(cost !== undefined && { cost }) };
}

// The client merges each metadata chunk into a new object, so one read per object holds.
const turns = new WeakMap<object, { usage?: TokenUsage; cost?: number }>();

/** A chat's tokens, every answer's summed, and their cost when every answer with tokens has one. */
export function threadUsage(messages: readonly { role: string; metadata?: unknown }[]): {
  usage?: TokenUsage;
  cost?: number;
} {
  let usage: TokenUsage | undefined;
  let cost: number | undefined = 0;
  for (const { role, metadata } of messages) {
    if (role !== "assistant" || typeof metadata !== "object" || metadata === null) continue;
    let turn = turns.get(metadata);
    if (!turn) {
      turn = turnUsage(metadata);
      turns.set(metadata, turn);
    }
    if (!turn.usage) continue;
    usage = usage ? sumUsage(usage, turn.usage) : turn.usage;
    cost = cost !== undefined && turn.cost !== undefined ? cost + turn.cost : undefined;
  }
  return usage ? { usage, ...(cost !== undefined && { cost }) } : {};
}

/** A turn's tokens and cost as an answer's meta shows them: "12.3K tokens · $0.04". */
export function usageText({ usage, cost }: { usage?: TokenUsage | undefined; cost?: number | undefined }) {
  if (!usage) return undefined;
  const tokens = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(
    (usage.input ?? 0) + (usage.output ?? 0),
  );
  if (cost === undefined) return `${tokens} tokens`;
  const dollars =
    cost > 0 && cost < 0.01
      ? "<$0.01"
      : new Intl.NumberFormat("en", { style: "currency", currency: "USD" }).format(cost);
  return `${tokens} tokens · ${dollars}`;
}

const same = (a: TurnSummary, b: TurnSummary) =>
  a.kinds === b.kinds &&
  JSON.stringify({ ...a, kinds: undefined }) === JSON.stringify({ ...b, kinds: undefined });

/** Summarizes a mapped message. `steps` counts its `step-start` parts, which mapping drops. */
export function summarize(
  message: Message,
  steps: number,
  {
    stopped,
    now,
    previous,
    latest,
    startedAt,
  }: Omit<SummarizeOptions, "status"> & { latest?: boolean; startedAt?: number | undefined } = {},
  kinds?: Record<string, ToolSummary>,
): TurnSummary {
  const running = message.status === "submitted" || message.status === "streaming";
  // Only the chat's last turn, once it's ready, can still be waiting on a client tool; an earlier one was left.
  const ended = latest === true && message.status === "complete" && !stopped;
  const items: StepGroupItem[] = [];
  for (const part of message.parts) {
    if (part.type !== "step" || part.step.kind !== "tool") continue;
    const { call } = part.step;
    let { status } = part.step;
    if (!running && (status === "running" || status === "pending")) {
      // A call that waits for its output once the turn has ended is a client tool, one without `execute`.
      const client = ended && call.input.state === "ready" && !call.output && !call.approval;
      status = client ? "awaiting-input" : "cancelled";
    }
    // A coding agent's built-in may be worded under its native name, as its renderer is.
    const kind = kinds && !Object.hasOwn(kinds, call.name) && call.nativeName ? call.nativeName : call.name;
    const item: StepGroupItem = { id: call.toolCallId, status, kind };
    const words = kinds && Object.hasOwn(kinds, kind) ? kinds[kind] : undefined;
    const named = words?.target?.((call.input.value ?? {}) as never);
    if (named) item.target = named;
    items.push(item);
  }
  const statuses = new Set(items.map((item) => item.status));
  let status: StepStatus = URGENCY.find((each) => statuses.has(each)) ?? "complete";
  if (running && (status === "complete" || status === "cancelled" || items.length === 0)) status = "running";
  else if (message.status === "error" && status === "complete") status = "error";
  else if ((stopped || message.status === "aborted") && status === "complete") status = "cancelled";

  const summary: TurnSummary = {
    status,
    items,
    steps,
    needsYou: items.filter((item) => item.status === "awaiting-input").length,
  };
  const metadata = record(message.metadata);
  const end = time(metadata.finishedAt ?? (running ? now : undefined));
  // A continuation after an approval writes its own `createdAt`; the turn started at the first.
  const created = time(metadata.createdAt);
  const start = startedAt !== undefined && !(created <= startedAt) ? startedAt : created;
  const seconds = Math.round((end - start) / 1000);
  if (seconds >= 0) summary.durationSeconds = seconds;
  const { usage, cost } = turnUsage(metadata);
  if (usage) summary.usage = usage;
  if (cost !== undefined) summary.cost = cost;
  if (kinds) summary.kinds = kinds;
  if (previous && same(previous, summary)) return previous;
  if (previous && JSON.stringify(previous.items) === JSON.stringify(items)) summary.items = previous.items;
  return summary;
}

/**
 * Step Group's options for a turn's folded work. `titleStyle: "time"` reads a finished turn as how long it worked and
 * how many steps ("Worked for 2 min", "14 steps") rather than what it did.
 */
type GroupOptions = { minItems?: number; maxClauses?: number; titleStyle?: "work" | "time" };

/** Folds a turn's work into one Step Group: `true`, or Step Group's `minItems`, `maxClauses` and `titleStyle`. */
export type ChatGroup = boolean | GroupOptions;
const GROUPED: GroupOptions = { maxClauses: 3 };
const grouped = new WeakMap<GroupOptions, GroupOptions>();

/**
 * Step Group's options for `group`, which is on unless `false`: its line names up to three kinds of work. One object
 * per `group`, so rows given it don't render again.
 */
export function chatGroup(group: ChatGroup | undefined): GroupOptions | undefined {
  if (group === false) return undefined;
  if (typeof group !== "object") return GROUPED;
  let options = grouped.get(group);
  if (!options) {
    options = { ...GROUPED, ...group };
    grouped.set(group, options);
  }
  return options;
}

/** A message's `metadata.createdAt` in milliseconds, `NaN` without one. */
export const createdAt = (message: { metadata?: unknown }) => time(record(message.metadata).createdAt);

/**
 * The index of the first message newer than the reader's last visit, for Conversation's `newSince`: the message after
 * `id` (or after the last piece split from it), else the first whose `metadata.createdAt` is after `at`. `undefined`
 * when none is newer.
 */
function newSinceIndex(
  messages: readonly { id: string; metadata?: unknown }[],
  { id, at }: Seen,
): number | undefined {
  let index = -1;
  if (id !== undefined) {
    for (let i = messages.length - 1; i >= 0 && index === -1; i--) {
      const each = (messages[i] as { id: string }).id;
      if (each === id || each.startsWith(`${id}:`)) index = i + 1;
    }
  } else if (at !== undefined) {
    const seen = time(at instanceof Date ? at.getTime() : at);
    index = messages.findIndex((message) => createdAt(message) > seen);
  }
  return index >= 0 && index < messages.length ? index : undefined;
}

type Seen = { id?: string | undefined; at?: Date | number | string | undefined };

/**
 * `newSinceIndex` for one conversation, found once among the messages it first has, so a message sent or streamed
 * during the visit never takes the divider and a chunk doesn't search again. Found again when `seen` or the first
 * message changes, as when older messages load or another chat shows.
 */
export function createNewSince() {
  let key: string | undefined;
  let index: number | undefined;
  return (messages: readonly { id: string; metadata?: unknown }[], seen: Seen) => {
    const at = seen.at instanceof Date ? seen.at.getTime() : seen.at;
    const next = `${seen.id ?? ""}\n${at ?? ""}\n${messages[0]?.id ?? ""}`;
    if (next !== key && messages.length > 0) {
      key = next;
      index = newSinceIndex(messages, seen);
    }
    return index !== undefined && index < messages.length ? index : undefined;
  };
}

/**
 * The parts of a turn its summary folds: everything up to its last tool call, so the answer after it stays out.
 * While the turn `streams`, everything once a tool has run, so a part never moves out of the group and back in as
 * the next tool arrives; the answer moves out once, when the turn ends. Thinking right after the last tool folds
 * with it, but while it streams it stays out, in view, until it's done.
 */
export function workParts<Part extends { type: string; step?: { kind: string }; state?: string }>(
  parts: readonly Part[],
  streams = false,
): { work: Part[]; after: Part[] } {
  const last = parts.findLastIndex((part) => part.type === "step" && part.step?.kind === "tool");
  let end = last + 1;
  // Thinking right after the last tool is work too, folded with it.
  while (end > 0 && parts[end]?.type === "reasoning") end++;
  if (streams && last >= 0) end = parts.length;
  // The thinking that's streaming stays in view below the group, whoever closed it; it folds once it's done.
  const tail = parts[end - 1];
  if (streams && end > last + 1 && tail?.type === "reasoning" && tail.state === "streaming") end--;
  return { work: parts.slice(0, end), after: parts.slice(end) };
}

/**
 * A chat row's height before it's measured, by its kind, so `ChatConversation`'s virtualized rows start close to their
 * size: a person's message (a one-line bubble measures 67px), an answer whose work folds into a Step Group line above
 * it (141px with a two-line answer), or an answer.
 */
export const rowEstimate = (
  message: { role: string; summary?: TurnSummary } | undefined,
  grouped: boolean,
) => (message?.role === "user" ? 64 : grouped && message?.summary?.items.length ? 144 : 120);

/** Whether a mapped message's turn still streams. */
export const streams = (message: { status: string }) =>
  message.status === "submitted" || message.status === "streaming";

export const stepStarts = (message: UIMessage) =>
  message.parts.filter((part: { type: string }) => part.type === "step-start").length;
