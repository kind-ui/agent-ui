// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { LanguageModelUsage, TextStreamPart, ToolSet } from "ai";

/** A model's prices in US dollars per token. Cached reads and writes are priced apart only when given. */
export interface UsagePrice {
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
}

/** Prices by model id. */
export type UsagePrices = Record<string, UsagePrice>;

type Count = number | null;

/** The AI SDK's `LanguageModelUsage` without `raw`, a missing count `null`, so a later step's replaces it. */
export interface UsageTokens {
  inputTokens: Count;
  inputTokenDetails: { noCacheTokens: Count; cacheReadTokens: Count; cacheWriteTokens: Count };
  outputTokens: Count;
  outputTokenDetails: { textTokens: Count; reasoningTokens: Count };
  totalTokens: Count;
}

/** One request's tokens so far, and their cost: `null` once a step couldn't be priced. */
export interface UsageRun {
  usage: UsageTokens;
  cost?: number | null;
}

/** What `usageMetadata` writes, which the AI SDK's client deep-merges into the answer's `metadata`. */
export interface UsageMetadata {
  createdAt?: number;
  model?: string;
  finishedAt?: number;
  /** The last step's tokens: what the next call sends, so how full the context window is. */
  usage?: UsageTokens;
  /** Each request's tokens by run id, so a turn continued after an approval keeps the first request's. */
  runs?: Record<string, UsageRun>;
}

type FinishStep = Extract<TextStreamPart<ToolSet>, { type: "finish-step" }>;

export interface UsageMetadataOptions {
  /** Prices by model id, like `pricesFromGateway`'s. Without them or `price`, there's no cost. */
  prices?: UsagePrices;
  /** The model the prices are looked up by, and written on `start`. Defaults to each step's response model id. */
  model?: string;
  /** A step's cost in US dollars, which wins over `prices`; `undefined` falls back to them. */
  price?: (part: FinishStep) => number | undefined;
}

const tokens = (usage: LanguageModelUsage): UsageTokens => ({
  inputTokens: usage.inputTokens ?? null,
  inputTokenDetails: {
    noCacheTokens: usage.inputTokenDetails?.noCacheTokens ?? null,
    cacheReadTokens: usage.inputTokenDetails?.cacheReadTokens ?? null,
    cacheWriteTokens: usage.inputTokenDetails?.cacheWriteTokens ?? null,
  },
  outputTokens: usage.outputTokens ?? null,
  outputTokenDetails: {
    textTokens: usage.outputTokenDetails?.textTokens ?? null,
    reasoningTokens: usage.outputTokenDetails?.reasoningTokens ?? null,
  },
  totalTokens: usage.totalTokens ?? null,
});

const add = (a: Count, b: Count): Count => (a === null ? b : b === null ? a : a + b);
const sum = (a: UsageTokens, b: UsageTokens): UsageTokens => ({
  inputTokens: add(a.inputTokens, b.inputTokens),
  inputTokenDetails: {
    noCacheTokens: add(a.inputTokenDetails.noCacheTokens, b.inputTokenDetails.noCacheTokens),
    cacheReadTokens: add(a.inputTokenDetails.cacheReadTokens, b.inputTokenDetails.cacheReadTokens),
    cacheWriteTokens: add(a.inputTokenDetails.cacheWriteTokens, b.inputTokenDetails.cacheWriteTokens),
  },
  outputTokens: add(a.outputTokens, b.outputTokens),
  outputTokenDetails: {
    textTokens: add(a.outputTokenDetails.textTokens, b.outputTokenDetails.textTokens),
    reasoningTokens: add(a.outputTokenDetails.reasoningTokens, b.outputTokenDetails.reasoningTokens),
  },
  totalTokens: add(a.totalTokens, b.totalTokens),
});

function priced(usage: UsageTokens, price: UsagePrice | undefined): number | null {
  if (!price || usage.inputTokens === null || usage.outputTokens === null) return null;
  const read = price.cacheRead === undefined ? 0 : (usage.inputTokenDetails.cacheReadTokens ?? 0);
  const write = price.cacheWrite === undefined ? 0 : (usage.inputTokenDetails.cacheWriteTokens ?? 0);
  return (
    (usage.inputTokens - read - write) * price.input +
    read * (price.cacheRead ?? 0) +
    write * (price.cacheWrite ?? 0) +
    usage.outputTokens * price.output
  );
}

// Run ids are unique per process without randomness: two requests that start in one millisecond differ by count.
let started = 0;

/**
 * The route's `messageMetadata` for the chat's defaults: `createdAt` (and `model`) on `start`, each step's `usage`
 * and the request's running total under `runs` on `finish-step`, and `finishedAt` on `finish`:
 * `toUIMessageStreamResponse({ messageMetadata: usageMetadata({ prices }) })`. Each `start` begins a new run, so
 * make one per request when requests can overlap.
 */
export function usageMetadata({ prices, model, price }: UsageMetadataOptions = {}) {
  let run = "";
  let total: UsageTokens | undefined;
  let cost: number | null = 0;
  return ({ part }: { part: TextStreamPart<ToolSet> }): UsageMetadata | undefined => {
    if (part.type === "start") {
      const createdAt = Date.now();
      run = `${createdAt}-${++started}`;
      total = undefined;
      cost = 0;
      return model === undefined ? { createdAt } : { createdAt, model };
    }
    if (part.type === "finish") return { finishedAt: Date.now() };
    if (part.type !== "finish-step") return undefined;
    const usage = tokens(part.usage);
    total = total ? sum(total, usage) : usage;
    if (!prices && !price) return { usage, runs: { [run]: { usage: total } } };
    const step = price?.(part) ?? priced(usage, prices?.[model ?? part.response.modelId]);
    cost = cost === null || step === null ? null : cost + step;
    return { usage, runs: { [run]: { usage: total, cost } } };
  };
}

type GatewayModel = {
  id: string;
  pricing?: {
    input: string;
    output: string;
    cachedInputTokens?: string;
    cacheCreationInputTokens?: string;
  } | null;
};

/** Prices from AI Gateway's `getAvailableModels()` list, skipping models it doesn't price. */
export function pricesFromGateway(models: readonly GatewayModel[]): UsagePrices {
  const prices: UsagePrices = {};
  for (const { id, pricing } of models) {
    if (!pricing) continue;
    const input = Number(pricing.input);
    const output = Number(pricing.output);
    if (!Number.isFinite(input) || !Number.isFinite(output)) continue;
    const price: UsagePrice = { input, output };
    // `Number(undefined)` is `NaN`, so an absent cache price stays absent.
    const read = Number(pricing.cachedInputTokens);
    const write = Number(pricing.cacheCreationInputTokens);
    if (Number.isFinite(read)) price.cacheRead = read;
    if (Number.isFinite(write)) price.cacheWrite = write;
    prices[id] = price;
  }
  return prices;
}
