import type { Label, LabelDefinition } from "../messages.js";
import type { ReviewThreadWords } from "./base.js";

const defaults = {
  label: "Comments",
  comments: { one: "{count} comment", other: "{count} comments" },
  resolved: "Resolved",
  resolving: "Resolving…",
  reopening: "Reopening…",
  reply: "Reply",
  resolve: "Resolve",
  reopen: "Reopen",
  edit: "Edit",
  delete: "Delete",
  cancel: "Cancel",
  save: "Save",
  sending: "Sending…",
  replyTo: "Reply to {title}",
  editComment: "Edit comment",
  placeholder: "Leave a reply",
  replyAdded: "Reply added",
  replyError: "Couldn't add reply",
  commentUpdated: "Comment updated",
  updateFailed: "Couldn't update comment",
  commentDeleted: "Comment deleted",
  deleteFailed: "Couldn't delete comment",
  resolvedThread: "Resolved",
  reopenedThread: "Reopened",
  resolveError: "Couldn't resolve",
  reopenError: "Couldn't reopen",
};

/** Review Thread's words (`messages.reviewThread`). */
export type ReviewThreadMessages = Record<keyof typeof defaults, Label> & ReviewThreadWords;

export const REVIEW_THREAD_MESSAGES: LabelDefinition<ReviewThreadMessages> = {
  name: "reviewThread",
  defaults,
};
