import type { Label, LabelDefinition } from "../messages.js";

/** Share Dialog's words (`messages.shareDialog`). */
export type ShareDialogMessages = {
  /** The trigger's words, unless `label` is set. */
  label: Label;
  /** The dialog's title, unless `dialogLabel` is set. */
  dialogLabel: Label;
  /** Names the visibility choices. */
  visibility: Label;
  private: Label;
  link: Label;
  privateDescription: Label;
  linkDescription: Label;
  /** Names the link field. */
  linkLabel: Label;
  createLink: Label;
  creatingLink: Label;
  copyLink: Label;
  copied: Label;
  stopSharing: Label;
  stopping: Label;
  done: Label;
  createFailed: Label;
  revokeFailed: Label;
  /** What an agent's request says it does, while `agentConfirm` is on. */
  agentConfirm: Label;
};

export const SHARE_DIALOG_MESSAGES: LabelDefinition<ShareDialogMessages> = {
  name: "shareDialog",
  defaults: {
    label: "Share",
    dialogLabel: "Share chat",
    visibility: "Who can open this chat",
    private: "Only you",
    link: "Anyone with the link",
    privateDescription: "Share a link to let others open this chat.",
    linkDescription: "The link shows this chat up to now.",
    linkLabel: "Link",
    createLink: "Create link",
    creatingLink: "Creating link",
    copyLink: "Copy link",
    copied: "Copied",
    stopSharing: "Stop sharing",
    stopping: "Stopping",
    done: "Done",
    createFailed: "Couldn't create a link",
    revokeFailed: "Couldn't stop sharing",
    agentConfirm: "Makes this chat visible to others",
  },
};
