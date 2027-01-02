// React's count budgets (plan D12). `writes`, `layoutReads` and `parses` are counted in every layer, `renders` are
// React's component renders and `notified` the parts UI SDK re-reads on web, so one table holds React's and Web's.
export const budgets = {
  // Timing, in milliseconds (`timing-budgets.spec.ts`), for a work row holding an answer with code and a table. Its
  // first open moves in the first frame drawn after the click, with no frame over `longestFrame`; a later open moves
  // within `firstMove` of the click.
  disclosureOpen: { firstMove: 32, longestFrame: 50 },
  conversationStream: { writes: 1, renders: 9, notified: 0 },
  // UI SDK's stick to bottom runs its pass (7 reads) on both the content's MutationObserver and its ResizeObserver,
  // which keeps rows in view still when rows above them change (`0.1.0-beta.17`).
  conversationFollow: { layoutReads: 18 },
  // Restoring renders the rows around the saved one, whatever the length: each is measured, and the stick to bottom
  // finds the row in view to keep still. Rows are 60, 64 or 84px, so the 1,000-row page has one more row in view.
  // React renders the rows the restore brings in from a Scheduler task, which races the next frame: when it commits
  // first their sizes land in one ResizeObserver round (122 reads, 139 under StrictMode), and when the frame wins the
  // stick to bottom and the virtualizer each take one more round (141, and 174 under StrictMode). The other layers
  // render synchronously and count the same either way. `aiChatScroll` reads 114 on a quiet machine, more under load.
  conversationRestore: { writes: 28, renders: 50, notified: 0, layoutReads: 176 },
  markdownStream: { parses: 1, writes: 4, renders: 6, notified: 3 },
  // An option change renders every part of the tool and its input's Code Block, shown or not: 28 since Tool's Retry
  // and Code Block's Diagram joined them.
  toolStream: { writes: 14, renders: 28, notified: 17 },
  // A chunk that wraps the last line runs the stick to bottom's pass on a mutation and a resize, and the scroll after.
  terminalChunk: { writes: 6, renders: 6, notified: 4, layoutReads: 28 },
  // A new line in a full viewport reads layout 36 times (37 under StrictMode, which binds the new line twice): the
  // virtualizer adds a row and drops one, and UI SDK's stick to bottom runs its pass on each mutation and each resize.
  // Terminal's messages provider (#395) renders once more.
  terminalLine: { writes: 8, renders: 9, notified: 5, layoutReads: 37 },
  // The fixture's segments fit on one line and their header has a set height, so how many are in view doesn't depend
  // on the platform's fonts.
  // A streamed line adds its row and renders its file's parts. Past 400 rows, the table also grows and the rows leaving
  // the view are dropped, as many in a file of 1,000 lines as in one of 20,000.
  diffStream: { writes: 1, renders: 21, notified: 21, layoutReads: 18 },
  diffStreamLong: { writes: 4, renders: 31, notified: 31, layoutReads: 38 },
  transcriptWord: { writes: 3, renders: 3, notified: 3, layoutReads: 4 },
  // 10 layout reads since UI SDK 0.1.0-beta.25 (9 on React and 8 on Web before), 11 under StrictMode, which binds the
  // segment it scrolls into view twice, so the virtualizer measures it twice.
  transcriptSegment: { writes: 32, renders: 32, notified: 35, layoutReads: 11 },
  transcriptSearch: { writes: 72, renders: 201, notified: 140, layoutReads: 2 },
  // The fixture's chips are all 120px wide, whatever the fonts, so the same two show at 10 and 200.
  // Widths come from a ResizeObserver's entries, so fitting the chips reads no layout.
  contextChip: { writes: 27, renders: 8, notified: 9, layoutReads: 0 },
  remount: { nodes: 0, listeners: 0 },
  // Virtualized since Wave 8: a chunk that grows the answer past a row's edge moves the window by a row, which mounts
  // one row and drops one (27 writes when that row holds a Tool's code block); every other chunk writes 3.
  aiChatChunk: { writes: 27, renders: 25, notified: 0 },
  aiChatMount: { kept: 1 },
  // A 100px wheel step ten rows up from the end mounts the rows it brings in; rows still in view keep their elements.
  // Since Wave 9 each row mounts its More menu's trigger and empty content, kept in the page so agents don't see Menu
  // (its rows mount when it first opens), and UI SDK's development build checks the name of each toolbar button it
  // mounts (the reads in `notified`).
  aiChatScroll: { writes: 41, renders: 168, notified: 3, layoutReads: 160 },
  // Switching back remounts the conversation (the fixture keys it by thread), so it renders its frame and the rows
  // around the reader's place, and the earlier part: the same at 50 and 1,000 messages. Rows cost what they do in
  // `aiChatScroll`. Mounting Conversation includes its messages-provider consumer.
  aiChatSwitch: { frames: 2, writes: 131, renders: 1750, notified: 17 },
  // A typed character moves at most a few marks; nothing else renders.
  aiChatFind: { writes: 8, renders: 0, notified: 0, layoutReads: 0 },
  // Change Review mounts only the selected file's Diff: the next file's parts render (a 4-line file here) and two list
  // rows, the same at 5 and 50 files. Keep all renders the Diff's summary and the shown file's parts. On Web, the
  // Diff's viewport reads a host's `tabindex` attribute (#360), so a host's own scroller can leave the Tab order.
  changeReviewSelect: { writes: 14, renders: 94, notified: 96, layoutReads: 0 },
  changeReviewKeepAll: { writes: 10, renders: 57, notified: 11 },

  // A virtualized model list renders only the rows near view, so an arrow key and a typed character cost the same at
  // 200 models as at 5,000. A key that scrolls adds the row coming into view; a character ranks every model and draws
  // the matches in view. StrictMode writes a few more, binding new rows twice.
  modelMove: { writes: 12, renders: 43, notified: 5 },
  modelSearch: { writes: 102, renders: 209, notified: 25 },
  // Wave 6 markers (AGENTS.md "Wave 6 shared-file markers"): each task adds its budgets right below its own line.

  // wave-6-task-2: Thread List

  // Rows are 36px in a 600px column, so as many are in view at 10 threads as at 1,000, whatever the fonts. Pinning
  // moves every row in view down one; appending to 10 threads fills the column with new rows. A row's time is one more
  // part per row: a render, a re-read and two writes (its `aria-hidden` and text) for each row a change reaches. The
  // second line and Unarchive are two more, rendered with the link and More even while absent. On Web a row writes its
  // `data-group` as it mounts and when pinning or unpinning moves it to another group (#385).
  threadSelect: { writes: 5, renders: 13, notified: 16, layoutReads: 2 },
  threadPin: { writes: 127, renders: 43, notified: 233, layoutReads: 2 },
  threadAppend: { writes: 256, renders: 98, notified: 99, layoutReads: 2 },

  // wave-6-task-11: Conversation Search

  // The fixture's rows are 48px in a 480px viewport, so the same rows are in view at 100 and 5,000 messages, and the
  // 480px track holds at most 120 marks, placed by index rather than measured. What a character costs beyond the rows
  // in view is the marks it moves: at 100 messages, about 40 marks come and go (3 writes each on web, which also
  // re-reads every mark); at 5,000 every 4px step holds a match whatever the search, so no mark moves.
  // Scrolling to the current match releases the stick to bottom, which finds the row in view to keep still (10 reads).
  conversationSearchType: { writes: 151, renders: 86, notified: 128, layoutReads: 14 },

  // A streamed row adds its `tr` (one write) and renders the body and the new row. The reads are the Scroll Area
  // measuring the content it grew (11, or 16 under StrictMode, which binds it twice); Web re-reads the table's root and
  // body.
  dataTableRow: { writes: 1, renders: 5, notified: 2, layoutReads: 16 },
  // Windowed (1,000 rows), a streamed row stays outside the window: it writes the table's `aria-rowcount`, the body's
  // spacer and the Scroll Area's overflow (3 writes); Web re-reads the table's root, the table and the body.
  dataTableWindowedRow: { writes: 3, renders: 4, notified: 3, layoutReads: 16 },

  // Generative UI: a data update renders the one Text bound to the changed path, its Markdown and the fixture's host
  // (9 renders, 2 writes), at 10 rows as at 500.
  genuiDataUpdate: { writes: 2, renders: 9, notified: 0, layoutReads: 0 },
};

export type Budgets = typeof budgets;
