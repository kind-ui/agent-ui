import type { Budgets } from "./react.js";

// Svelte's count budgets (plan D12), measured on Linux CI. Svelte has no component re-render, so its budgets
// are `writes`, `layoutReads` and `parses` only. `budgets.spec.ts` skips a case with no entry here.
export const budgets: Partial<Budgets> = {
  // Not a count budget: timing in ms (`timing-budgets.spec.ts`), as React's, measured headless on macOS, where a
  // later open moved at 13 to 16 ms on every layer.
  disclosureOpen: { firstMove: 32, longestFrame: 50 },
  conversationStream: { writes: 1, renders: 0, notified: 1 },
  // UI SDK's stick to bottom runs its pass on both the content's MutationObserver and its ResizeObserver
  // (`0.1.0-beta.17`), as on React.
  conversationFollow: { layoutReads: 18 },
  // Block anchors around each row that comes and goes cost extra writes.
  conversationRestore: { writes: 221, renders: 0, notified: 28, layoutReads: 160 },
  remount: { nodes: 0, listeners: 0 },
  // A chunk rewrites the streaming block's last text node and its `data-block-key`.
  markdownStream: { parses: 1, writes: 2, renders: 0, notified: 1 },

  // Writes stay flat; UI SDK Svelte re-reads each chip's attributes on a store change (`notified`), which D12 doesn't
  // budget for Svelte, so it holds the count at 200 chips.
  contextChip: { writes: 13, renders: 0, notified: 412, layoutReads: 0 },
  // As for a context chip, UI SDK Svelte re-reads every part's attributes on a store change.
  modelMove: { writes: 18, renders: 0, notified: 67 },
  modelSearch: { writes: 110, renders: 0, notified: 65 },

  // The first chunk also rewrites 11 unchanged `style` attributes on the Code Block's `pre` and scroll area parts:
  // `@ui-sdk/svelte` writes each part's merged inline style property by property and hands Svelte what the element
  // shows, which Svelte compares with the last style it wrote, not the element's. Later chunks write 1.
  toolStream: { writes: 17, renders: 0, notified: 16 },

  // The new line comes in and the first line in view leaves, each with its comment anchors; the virtualizer adds a row
  // and drops one, and the stick to bottom runs its pass on each mutation and each resize.
  terminalLine: { writes: 22, renders: 0, notified: 4, layoutReads: 29 },
  transcriptWord: { writes: 2, renders: 0, notified: 3, layoutReads: 4 },
  // 10 layout reads since UI SDK 0.1.0-beta.25 (8 before), as on React.
  transcriptSegment: { writes: 24, renders: 0, notified: 20, layoutReads: 10 },
  transcriptSearch: { writes: 110, renders: 0, notified: 140, layoutReads: 2 },

  // Keyed rows: selecting touches only the two rows whose state changed, at 10 threads as at 1,000.
  // 2 layout reads since UI SDK 0.1.0-beta.25 (0 before), as on React.
  threadSelect: { writes: 6, renders: 0, notified: 5, layoutReads: 2 },
  threadPin: { writes: 105, renders: 0, notified: 28, layoutReads: 2 },
  threadAppend: { writes: 105, renders: 0, notified: 46, layoutReads: 2 },
  // Each `@ui-sdk/svelte` part leaves block anchors (empty text and comment nodes) beside its element, which Svelte
  // removes one by one, so a mark leaving is about 9 mutation records where React's is 1: at 100 messages, about 34
  // marks leave per character. At 5,000 no mark moves, and Svelte writes 1.
  // Scrolling to the current match releases the stick to bottom, which finds the row in view to keep still (10 reads).
  conversationSearchType: { writes: 451, renders: 0, notified: 57, layoutReads: 14 },

  // The wrap and the scroll it causes, which removes the first line in view with its 8 anchors, land in one
  // measurement under load (AGENTS.md "Svelte conformance"); the stick to bottom runs its pass on the wrap's mutation
  // and resize too (28 reads when they share a window, as React's budget allows).
  terminalChunk: { writes: 13, renders: 0, notified: 2, layoutReads: 28 },
  // Keyed rows over messages that keep their objects: a chunk writes the last text node and notifies its Markdown.
  aiChatChunk: { writes: 33, renders: 0, notified: 13 },
  aiChatMount: { kept: 1 },
  // Rows carry their More menu's trigger and empty content since Wave 9, as on React.
  aiChatScroll: { writes: 163, renders: 0, notified: 60, layoutReads: 160 },
  aiChatSwitch: { frames: 2, writes: 454, renders: 0, notified: 567 },
  aiChatFind: { writes: 4, renders: 0, notified: 0, layoutReads: 0 },
  // Writes over React's are the block anchors `@ui-sdk/svelte` keeps beside each part, removed and added with the file.
  changeReviewSelect: { writes: 22, renders: 0, notified: 45, layoutReads: 0 },
  changeReviewKeepAll: { writes: 14, renders: 0, notified: 7 },

  // A streamed row adds its `tr` and renders only itself.
  dataTableRow: { writes: 1, renders: 0, notified: 2, layoutReads: 11 },
  // Windowed (1,000 rows), a streamed row stays outside the window: it writes the table's `aria-rowcount`, the body's
  // spacer and the Scroll Area's overflow (3 writes).
  dataTableWindowedRow: { writes: 3, renders: 0, notified: 3, layoutReads: 11 },
};
