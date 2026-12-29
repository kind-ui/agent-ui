import type { Budgets } from "./react.js";

// Solid's count budgets (plan D12), measured on Linux CI. Solid has no component re-render, so its `renders`
// are 0; `notified` is counted on every layer. `budgets.spec.ts` skips a case with no entry here.
export const budgets: Partial<Budgets> = {
  // Not a count budget: timing in ms (`timing-budgets.spec.ts`), as React's, measured headless on macOS, where a
  // later open moved at 13 to 16 ms on every layer.
  disclosureOpen: { firstMove: 32, longestFrame: 50 },
  conversationStream: { writes: 1, renders: 0, notified: 0 },
  // UI SDK's stick to bottom runs its pass on both the content's MutationObserver and its ResizeObserver
  // (`0.1.0-beta.17`), as on React.
  conversationFollow: { layoutReads: 18 },
  conversationRestore: { writes: 30, renders: 0, notified: 0, layoutReads: 160 },
  markdownStream: { parses: 1, writes: 4, renders: 0, notified: 3 },
  remount: { nodes: 0, listeners: 0 },

  // 5 writes, or 13 when the new chip's first measure lands inside the counted window, as it does under load.
  contextChip: { writes: 13, renders: 0, notified: 0, layoutReads: 0 },
  modelMove: { writes: 10, renders: 0, notified: 5 },
  modelSearch: { writes: 76, renders: 0, notified: 25 },

  toolStream: { writes: 6, renders: 0, notified: 3 },
  // A chunk updates only the last row's Markdown text: earlier messages keep their objects, so their rows aren't touched.
  aiChatChunk: { writes: 27, renders: 0, notified: 3 },
  aiChatMount: { kept: 1 },
  // Rows carry their More menu's trigger and empty content since Wave 9, as on React.
  aiChatScroll: { writes: 60, renders: 0, notified: 3, layoutReads: 160 },
  aiChatSwitch: { frames: 2, writes: 83, renders: 0, notified: 16 },
  aiChatFind: { writes: 0, renders: 0, notified: 0, layoutReads: 0 },

  // A chunk that wraps the last line runs the stick to bottom's pass on a mutation and a resize, and the scroll after
  // (8 and 20 reads, 28 when both land in one window, as React's budget allows).
  terminalChunk: { writes: 4, renders: 0, notified: 0, layoutReads: 28 },
  // The virtualizer adds a row and drops one, and the stick to bottom runs its pass on each mutation and each resize.
  terminalLine: { writes: 4, renders: 0, notified: 0, layoutReads: 29 },
  transcriptWord: { writes: 4, renders: 0, notified: 2, layoutReads: 4 },
  // 10 layout reads since UI SDK 0.1.0-beta.25 (8 before), as on React.
  transcriptSegment: { writes: 9, renders: 0, notified: 4, layoutReads: 10 },
  transcriptSearch: { writes: 66, renders: 0, notified: 0, layoutReads: 2 },

  // Thread List: pinning moves every row in view (29 writes at 10 threads, 48 at 1,000, where the column is full);
  // appending writes only the new rows in view (24 at 10, 1 at 1,000). No row renders again, nor is any part notified.
  // 2 layout reads since UI SDK 0.1.0-beta.25 (0 before), as on React.
  threadSelect: { writes: 4, renders: 0, notified: 0, layoutReads: 2 },
  // A pinned row writes its `data-group` as it moves to the Pinned group (#385).
  threadPin: { writes: 49, renders: 0, notified: 0, layoutReads: 2 },
  threadAppend: { writes: 24, renders: 0, notified: 0, layoutReads: 2 },

  // At 100 messages the writes are the marks a character moves; at 5,000 every step holds a match, so only the count
  // changes: the rows in view keep their nodes, since the highlights are painted, not rendered.
  // Scrolling to the current match releases the stick to bottom, which finds the row in view to keep still (10 reads).
  conversationSearchType: { writes: 115, renders: 0, notified: 0, layoutReads: 14 },

  changeReviewSelect: { writes: 14, renders: 0, notified: 0, layoutReads: 0 },
  changeReviewKeepAll: { writes: 10, renders: 0, notified: 0 },

  // A streamed row adds its `tr` and renders only itself.
  dataTableRow: { writes: 1, renders: 0, notified: 1, layoutReads: 11 },
  // Windowed (1,000 rows), a streamed row stays outside the window: it writes the table's `aria-rowcount`, the body's
  // spacer and the Scroll Area's overflow (3 writes).
  dataTableWindowedRow: { writes: 3, renders: 0, notified: 1, layoutReads: 11 },
};
