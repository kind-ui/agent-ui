import type { Label, LabelDefinition } from "../messages.js";
import { PICKER_TEXT, type PickerMessages } from "../picker/messages.js";

/** Thread Search's words (`messages.threadSearch`): Picker's, with the "New chat" row, pinned threads and the hints. */
export type ThreadSearchMessages = PickerMessages & {
  /** Names the "New chat" row. */
  newChat: Label;
  /** The pinned threads' group, or a pinned row's date while the host searches. */
  pinned: Label;
  /** The hint beside ↑↓. */
  navigate: Label;
  /** The hint beside ↵. */
  open: Label;
  /** The hint beside Esc. */
  close: Label;
};

export const THREAD_SEARCH_MESSAGES: LabelDefinition<ThreadSearchMessages> = {
  name: "threadSearch",
  defaults: {
    label: "Search chats",
    placeholder: "Search chats…",
    emptyText: "No chats found",
    ...PICKER_TEXT,
    newChat: "New chat",
    pinned: "Pinned",
    navigate: "Navigate",
    open: "Open",
    close: "Close",
  },
};
