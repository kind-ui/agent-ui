import type { Label, LabelDefinition } from "../messages.js";

/** Shortcuts Sheet's words (`messages.shortcutsSheet`). */
export type ShortcutsSheetMessages = {
  /** Names the trigger, the dialog and the sheet, unless `label` is set. */
  label: Label;
  /** The group of shortcuts with no scope or group. */
  general: Label;
  /** Shown when nothing is listed, unless `emptyText` is set. */
  empty: Label;
  /** The button that closes the sheet. */
  done: Label;
};

export const SHORTCUTS_SHEET_MESSAGES: LabelDefinition<ShortcutsSheetMessages> = {
  name: "shortcutsSheet",
  defaults: {
    label: "Keyboard shortcuts",
    general: "General",
    empty: "No shortcuts here.",
    done: "Done",
  },
};
