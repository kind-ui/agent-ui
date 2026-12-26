// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { TextStreamPart, ToolSet, UIMessageChunk } from "ai";
import type { PlanItem } from "../../../types/records.js";
import type { StepStatus } from "../../../types/step.js";

/** A UI message stream chunk for a `data-*` part. Chunks with one `id` replace each other in the message. */
export interface AgentDataChunk {
  type: `data-${string}`;
  id: string;
  data: unknown;
}

/**
 * Reads one `raw` stream part's value and gives the data chunks it maps to, none for a value it doesn't know.
 * Extras keep state, so make one per stream.
 */
export type AgentExtra = (rawValue: unknown) => readonly AgentDataChunk[];

/** A plan, `data-plan`: the whole list each time, in the agent's order. */
export interface AgentPlan {
  items: PlanItem[];
}

/** Usage, `data-usage`. Every value is the latest snapshot: a later chunk replaces it, never adds to it. */
export interface AgentUsage {
  /** How much of the context window is used. */
  context?: { used: number; size: number };
  /** The session's cost so far. */
  cost?: { amount: number; currency: string };
  /** The session's tokens so far, as the agent reported them when the turn ended. */
  tokens?: {
    total: number;
    input?: number;
    output?: number;
    reasoning?: number;
    cacheRead?: number;
    cacheWrite?: number;
  };
}

/** A terminal the agent runs, `data-terminal`: which one and its status. The agent's client holds its output. */
export interface AgentTerminal {
  terminalId: string;
  toolCallId: string;
  title?: string;
  status: StepStatus;
}

/** A subagent, `data-subagent`, shaped as Subagent's options. */
export interface AgentSubagent {
  id: string;
  label?: string;
  agentName?: string;
  /** Left out when the tool call with the same id says it. */
  status?: StepStatus;
  result?: string;
  error?: string;
  durationSeconds?: number;
}

/** The agent's mode, `data-mode`, such as its permission mode. */
export interface AgentMode {
  mode: string;
}

/** The data parts the extras write, for `UIMessage<Metadata, AgentDataTypes>`. A type, so it fits `UIDataTypes`. */
export type AgentDataTypes = {
  plan: AgentPlan;
  usage: AgentUsage;
  terminal: AgentTerminal;
  subagent: AgentSubagent;
  mode: AgentMode;
};

export interface AgentUIStreamOptions<Part, Chunk> {
  /** The agent's `fullStream`. */
  stream: ReadableStream<Part>;
  /** What to read from `raw` parts, such as `acp()`. */
  extras: readonly AgentExtra[];
  /** The AI SDK's own conversion, like `(stream) => toUIMessageStream({ stream, originalMessages })`. */
  convert: (stream: ReadableStream<Part>) => ReadableStream<Chunk>;
}

const KIND = "kind-ui.agent";
interface Marker {
  type: "custom";
  kind: typeof KIND;
  providerMetadata: { "kind-ui": { chunks: readonly AgentDataChunk[] } };
}

/**
 * The agent's UI message stream: the AI SDK's own conversion, with the data chunks the extras read from `raw` parts
 * where those parts were. Everything else is the SDK's, unchanged.
 */
export function agentUIStream<
  Part extends { type: string } = TextStreamPart<ToolSet>,
  Chunk = UIMessageChunk,
>(options: AgentUIStreamOptions<Part, Chunk>): ReadableStream<Chunk | AgentDataChunk> {
  const { stream, extras, convert } = options;
  // The SDK drops `raw` parts and keeps `custom` ones in place, so the chunks ride a `custom` part through it.
  const marked = stream.pipeThrough(
    new TransformStream<Part, Part>({
      transform(part, controller) {
        controller.enqueue(part);
        if (part.type !== "raw") return;
        const { rawValue } = part as { rawValue?: unknown };
        const chunks = extras.flatMap((extra) => extra(rawValue));
        if (chunks.length === 0) return;
        const marker: Marker = { type: "custom", kind: KIND, providerMetadata: { "kind-ui": { chunks } } };
        controller.enqueue(marker as unknown as Part);
      },
    }),
  );
  return convert(marked).pipeThrough(
    new TransformStream<Chunk, Chunk | AgentDataChunk>({
      transform(chunk, controller) {
        const marker = chunk as Partial<Marker>;
        if (marker.type !== "custom" || marker.kind !== KIND) return controller.enqueue(chunk);
        for (const each of marker.providerMetadata?.["kind-ui"].chunks ?? []) controller.enqueue(each);
      },
    }),
  );
}
