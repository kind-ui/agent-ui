import type { Budgets } from "./react.js";

// Vue's count budgets (plan D12), measured on Linux CI. Its `renders` are component updates through Vue's
// DevTools hook. `budgets.spec.ts` skips a
// case with no entry here.
export const budgets: Partial<Budgets> = {
  // Not a count budget: timing in ms (`timing-budgets.spec.ts`), as React's, measured headless on macOS, where a
  // later open moved at 13 to 16 ms on every layer.
  disclosureOpen: { firstMove: 32, longestFrame: 50 },
  // A streamed token updates the last row and Conversation's messages-provider consumer, at 10 rows as at 500.
  conversationStream: { writes: 1, renders: 12, notified: 0 },
  // UI SDK's stick to bottom runs its pass on both the content's MutationObserver and its ResizeObserver
  // (`0.1.0-beta.17`), as on React.
  conversationFollow: { layoutReads: 18 },
  conversationRestore: { writes: 28, renders: 22, notified: 0, layoutReads: 160 },
  markdownStream: { parses: 1, writes: 2, renders: 5, notified: 0 },
  modelMove: { writes: 10, renders: 9, notified: 5 },
  modelSearch: { writes: 72, renders: 116, notified: 25 },
  remount: { nodes: 0, listeners: 0 },
  // A chunk updates the conversation's content and the last row; the frame, the composer and earlier rows don't. The
  // content part updates once more while a sent turn's room below shrinks with the answer.
  aiChatChunk: { writes: 27, renders: 20, notified: 0 },
  aiChatMount: { kept: 1 },
  // Vue counts each new row's parts updating as they bind. Rows carry their More menu's trigger and empty content since
  // Wave 9, as on React.
  aiChatScroll: { writes: 41, renders: 395, notified: 3, layoutReads: 160 },
  aiChatSwitch: { frames: 2, writes: 114, renders: 1010, notified: 17 },
  aiChatFind: { writes: 0, renders: 0, notified: 0, layoutReads: 0 },

  contextChip: { writes: 5, renders: 9, notified: 0, layoutReads: 0 },

  // Streamed input renders one tool's parts, each default part a wrapper and its part, at 10 tools as at 500.
  toolStream: { writes: 6, renders: 30, notified: 3 },

  // A chunk updates the last line's two components; a chunk that wraps it shifts the window at 1,000 lines, which
  // renders the output part twice, never the other lines, and runs the stick to bottom's pass on a mutation and a
  // resize, and the scroll after.
  terminalChunk: { writes: 4, renders: 10, notified: 0, layoutReads: 28 },
  // A new line renders the output part and the line that was last, and mounts the new one, at 10 lines as at 1,000;
  // the virtualizer adds a row and drops one, and the stick to bottom runs its pass on each mutation and each resize.
  // Terminal's messages provider (#395) updates once more.
  terminalLine: { writes: 4, renders: 12, notified: 0, layoutReads: 29 },
  // Playback writes the word's mark straight to the element, so no segment or word renders.
  transcriptWord: { writes: 2, renders: 4, notified: 2, layoutReads: 4 },
  // Following the next segment renders the list and mounts the segments it scrolls into view.
  // 10 layout reads since UI SDK 0.1.0-beta.25 (8 before), as on React.
  transcriptSegment: { writes: 7, renders: 24, notified: 4, layoutReads: 10 },
  // A search renders the segments in view whose marks changed, at 100 segments as at 5,000.
  transcriptSearch: { writes: 44, renders: 48, notified: 0, layoutReads: 2 },

  // Rows are their own components with stable slots, so selecting, pinning and loading more render only the rows they
  // change and those that come into view, at 10 threads as at 1,000.
  // 2 layout reads since UI SDK 0.1.0-beta.25 (0 before), as on React.
  threadSelect: { writes: 4, renders: 12, notified: 0, layoutReads: 2 },
  // A pinned row moves into the Pinned group, so it writes its `data-group` (#385).
  threadPin: { writes: 47, renders: 52, notified: 0, layoutReads: 2 },
  threadAppend: { writes: 24, renders: 50, notified: 0, layoutReads: 2 },
  // A search renders the rows whose marks changed; at 5,000 messages the mark track is already full. Scrolling to the
  // current match releases the stick to bottom, which finds the row in view to keep still (10 reads).
  // The Conversation messages-provider consumer updates for the query and the resulting marks.
  conversationSearchType: { writes: 51, renders: 26, notified: 0, layoutReads: 14 },
  // Only the selected file's Diff is mounted, so the next file and Keep all cost the same at 5 files as at 50. Keep all
  // writes 3 more nodes than React: Vue swaps a comment anchor for each part that leaves or enters (Undo, Keep, outcome).
  // File Tree's messages provider (#395) updates once more on a new selection.
  changeReviewSelect: { writes: 14, renders: 63, notified: 0, layoutReads: 0 },
  changeReviewKeepAll: { writes: 13, renders: 21, notified: 0 },

  // A streamed row adds its `tr` and renders only itself.
  dataTableRow: { writes: 1, renders: 6, notified: 1, layoutReads: 11 },
  // Windowed (1,000 rows), a streamed row stays outside the window: it writes the table's `aria-rowcount`, the body's
  // spacer and the Scroll Area's overflow (3 writes).
  dataTableWindowedRow: { writes: 3, renders: 6, notified: 1, layoutReads: 11 },
};
