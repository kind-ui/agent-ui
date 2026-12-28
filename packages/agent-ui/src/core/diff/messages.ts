import type { Label, LabelDefinition } from "../messages.js";

/** Diff's words for files loaded on open and comment actions (`messages.diff`). */
export type DiffMessages = {
  /** An unloaded file's note before it opens. */
  notLoaded: Label;
  /** An unloaded file's note while `onLoadFile` runs. */
  loading: Label;
  /** An unloaded file's note after `onLoadFile` rejects. */
  loadFailed: Label;
  /** Announced when `onLoadFile` rejects. Gets `{path}`. */
  loadFailedAnnouncement: Label<{ path: string }>;
  /** A file comment's title. */
  fileComment: Label;
  /** The file header's Comment button. */
  comment: Label;
  /** Names the file header's Comment button. Gets `{path}`. */
  commentOnFile: Label<{ path: string }>;
  edit: Label;
  delete: Label;
  /** Names the text box while a comment is edited. */
  editComment: Label;
  /** The composer's submit button while a comment is edited. */
  save: Label;
  commentUpdated: Label;
  commentDeleted: Label;
  updateFailed: Label;
  deleteFailed: Label;
};

export const DIFF_MESSAGES: LabelDefinition<DiffMessages> = {
  name: "diff",
  defaults: {
    notLoaded: "Changes not loaded",
    loading: "Loading changes…",
    loadFailed: "Couldn't load changes. Close and reopen to retry.",
    loadFailedAnnouncement: "Couldn't load changes for {path}",
    fileComment: "File comment",
    comment: "Comment",
    commentOnFile: "Comment on {path}",
    edit: "Edit",
    delete: "Delete",
    editComment: "Edit comment",
    save: "Save",
    commentUpdated: "Comment updated",
    commentDeleted: "Comment deleted",
    updateFailed: "Couldn't update comment",
    deleteFailed: "Couldn't delete comment",
  },
};
