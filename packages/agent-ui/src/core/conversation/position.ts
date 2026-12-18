// Spec §2 exception "Conversation position restore": the one place the conversation reads or writes its viewport's
// scroll position. Remove `scrollViewTo` once UI SDK's `scrollToIndex` takes an offset within the row.

/** Where the reader is in a conversation, to bring them back with `restore`. */
export type ConversationPosition = {
  /** The `rowKey` of the first message in view. */
  key: string;
  /** How far the view is scrolled past that message's start, in pixels; negative in the space above the first one. */
  offset: number;
  /** Whether the reader was at the newest message, following it. Restoring follows again. */
  atEnd: boolean;
};

type Row = { readonly index: number; readonly key: string; readonly start: number; readonly size: number };

/** The first of `rows` (sorted by index) that reaches below `top`, and how far `top` is past its start. */
export const firstInView = (
  rows: readonly Row[],
  top: number,
): { key: string; offset: number } | undefined => {
  const row = rows.find((each) => each.start + each.size > top) ?? rows.at(-1);
  return row && { key: row.key, offset: top - row.start };
};

/** The index of the message whose key is `key`, or -1 when it's gone. */
export const indexOfKey = (key: string, count: number, keyOf: (index: number) => string) => {
  for (let index = count - 1; index >= 0; index--) if (keyOf(index) === key) return index;
  return -1;
};

export const scrollTopOf = (el: HTMLElement) => el.scrollTop;

/** The exception's one write: puts a restored row's saved offset back, after `scrollToIndex` brought the row in. */
export const scrollViewTo = (el: HTMLElement, top: number) => {
  el.scrollTop = top;
};
