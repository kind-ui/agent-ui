import type {
  ConversationPosition,
  ConversationRetryDetails,
  ConversationStatus,
} from "@kind-ui/agent-ui/core";

export type ConversationStates = {
  set(status: ConversationStatus, count?: number, error?: string): void;
  resolveRetry(): void;
  rejectRetry(): void;
  retries: { reason: string; source: string }[];
};

export function retryRecorder() {
  const retries: ConversationStates["retries"] = [];
  let settle: { resolve(): void; reject(reason: unknown): void } | undefined;
  return {
    retries,
    onRetry: (details: ConversationRetryDetails) => {
      retries.push({ reason: details.reason, source: details.source });
      return new Promise<void>((resolve, reject) => {
        settle = { resolve, reject };
      });
    },
    resolveRetry: () => settle?.resolve(),
    rejectRetry: () => settle?.reject(new Error("still failing")),
  };
}

/** The `restore` page's handles: two threads in one conversation, switched by `positionKey`. */
export type ConversationRestore = {
  show(thread: "a" | "b"): void;
  /** Switches to `thread` with no messages, then hands them over in a second render, as a chat that loads does. */
  showLate(thread: "a" | "b"): void;
  /** Web's resolves once the element is back, since UI SDK unbinds a removed element only a microtask later. */
  remount(): unknown;
  position(): ConversationPosition | undefined;
  restore(position: ConversationPosition | undefined): void;
};

/** Every layer's `restore` page keeps its positions here, as a host keeps them for the tab's life. */
export const restorePositions = new Map<string, ConversationPosition>();

/** The `restore` page's row count, from `?rows=`. */
export const restoreRows = (params: URLSearchParams) => Number(params.get("rows") ?? 1000);
