import {
  type ConversationPosition,
  type ConversationRetryDetails,
  type ConversationStatus,
  createFollowController,
  type FollowMinimapTurn,
} from "@kind-ui/agent-ui/core";

export const hostTurns: readonly FollowMinimapTurn[] = [
  { index: 0, offset: 0, preview: { title: "First turn", excerpt: "Opening reply" } },
  { index: 2, offset: 48, preview: { title: "Next turn" } },
];

export function fixtureFollow(viewport: () => HTMLElement | undefined | null) {
  return createFollowController({
    initialCount: 10,
    scrollToIndex: (index, { behavior }) => viewport()?.scrollTo({ top: index * 24, behavior }),
  });
}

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

/** The `earlier` page's handles: how many times it asked for older messages, the next page to hand over, and a new message. */
export type ConversationEarlier = { calls(): number; release(): void; append(): void };

/**
 * Older messages for every layer's `earlier` page: each `load` waits for `release()`, then `add`s a page of 30. After
 * two pages, `end()` says there are none left. `append` adds a new message at the end.
 */
export function earlierPager(add: (count: number) => void, end: () => void, append: () => void) {
  const waiting: (() => void)[] = [];
  let calls = 0;
  let pages = 0;
  const handle: ConversationEarlier = { calls: () => calls, release: () => waiting.shift()?.(), append };
  const load = () => {
    calls += 1;
    return new Promise<void>((resolve) =>
      waiting.push(() => {
        add(30);
        pages += 1;
        if (pages === 2) end();
        resolve();
      }),
    );
  };
  return { load, handle };
}

/** Every layer's conversation pages cycle through these lines, a person's message then the reply to it. */
export const conversationLines = [
  "How do I keep a chat scrolled to the newest reply?",
  "Follow the end while the reader is at the bottom, and let go the moment they scroll up. A jump control brings them back, with a count of what arrived while they were away.",
  "And long histories?",
  "Render only the rows in view and measure each one as it mounts, so the scrollbar stays steady.",
];

/** The `turns-virtual` page's turn previews: the turn's own message, the start of its reply and a fixed time. */
export const turnPreviewFixture = (index: number) => ({
  title: conversationLines[index % conversationLines.length] as string,
  excerpt: conversationLines[(index + 1) % conversationLines.length] as string,
  time: "2026-11-14T22:14:00Z",
});
