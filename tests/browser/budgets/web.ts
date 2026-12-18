import { type Budgets, budgets as react } from "./react.js";

// Web's count budgets are React's table, where each row's `notified` is Web's and its `renders` React's, apart from
// the rows below, where Web's `writes` and `layoutReads` differ from React's.
export const budgets: Budgets = {
  ...react,
  // `bindChat` re-reads the streamed message, its content and its Markdown.
  aiChatChunk: { ...react.aiChatChunk, notified: 3 },
  // UI SDK's stick to bottom reads layout 22 times on web for a new message, against 18 on React.
  conversationFollow: { layoutReads: 22 },
  // Web builds the next file's parts and each row's cells one by one.
  changeReviewSelect: { ...react.changeReviewSelect, writes: 174 },
  changeReviewKeepAll: { ...react.changeReviewKeepAll, writes: 13 },
  // Web builds a new row's cells one by one.
  diffStream: { ...react.diffStream, writes: 19 },
  terminalLine: { ...react.terminalLine, layoutReads: 29 },
  transcriptSearch: { ...react.transcriptSearch, writes: 22 },
};
