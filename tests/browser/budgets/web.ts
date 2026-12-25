import { type Budgets, budgets as react } from "./react.js";

// Web's count budgets are React's table, where each row's `notified` is Web's and its `renders` React's, apart from
// the rows below, where Web's `writes` and `layoutReads` differ from React's.
export const budgets: Budgets = {
  ...react,
  // `bindChat` re-reads the streamed message, its content and its Markdown.
  aiChatChunk: { ...react.aiChatChunk, writes: 11, notified: 40 },
  // Rows carry their More menu's trigger and empty content since Wave 9, as on React.
  aiChatScroll: { writes: 362, renders: 0, notified: 176, layoutReads: 160 },
  // `bindThreads` binds the chat again on a switch, which draws the rows around the reader's place anew.
  aiChatSwitch: { frames: 2, writes: 3099, renders: 0, notified: 1209 },
  aiChatFind: { writes: 8, renders: 0, notified: 5, layoutReads: 0 },
  // UI SDK's stick to bottom reads layout 22 times on web for a new message, against 18 on React.
  conversationFollow: { layoutReads: 22 },
  conversationRestore: { writes: 104, renders: 0, notified: 30, layoutReads: 160 },
  // Web builds the next file's parts and each row's cells one by one.
  changeReviewSelect: { ...react.changeReviewSelect, writes: 174 },
  changeReviewKeepAll: { ...react.changeReviewKeepAll, writes: 13, notified: 12 },
  // Web builds a new row's cells one by one.
  diffStream: { ...react.diffStream, writes: 19, layoutReads: 22 },
  diffStreamLong: { ...react.diffStreamLong, writes: 31 },
  terminalLine: { ...react.terminalLine, layoutReads: 29 },
  transcriptSegment: { ...react.transcriptSegment, layoutReads: 10 },
  transcriptSearch: { ...react.transcriptSearch, writes: 22 },
  // Web draws the rows and marks itself, element by element.
  modelMove: { writes: 53, renders: 0, notified: 91 },
  modelSearch: { writes: 237, renders: 0, notified: 113 },
  // A Text's `kind-markdown` reflects its new `source` into an attribute, and re-reads its parts with the Text's.
  genuiDataUpdate: { ...react.genuiDataUpdate, writes: 3, notified: 3 },
};
