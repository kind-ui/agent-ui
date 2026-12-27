import { COPY_MESSAGES, type CopyMessages } from "../clipboard.js";
import type { Label, LabelDefinition } from "../messages.js";
import { WORDS } from "../words.js";

/** The words Notice and Guardrail Notice share: the variants' names, Dismiss and the reset line. */
export type NoticeBaseMessages = {
  /** Names the mark of an `"info"` notice. */
  info: Label;
  success: Label;
  warning: Label;
  error: Label;
  dismiss: Label;
  /** An `"error"` notice's reset line once its limit has reset. */
  sendAgain: Label;
  /** An `"error"` notice's reset line in the last hour. Gets `{time}`, like "42 min". */
  sendAgainIn: Label<{ time: string }>;
  /** The reset line of another variant once its limit has reset. */
  limitReset: Label;
  /** The reset line in the last hour. Gets `{time}`, like "42 min". */
  resetsIn: Label<{ time: string }>;
  /** The reset line before then. Gets `{when}`, like "Tuesday at 9:00 AM". */
  resetsAt: Label<{ when: string }>;
};

/** Notice's words (`messages.notice`), which Guardrail Notice reads too, with the copy words it shares. */
export type NoticeMessages = NoticeBaseMessages &
  CopyMessages & {
    /** The copy button's text, at `"error"` with `copyText`. */
    copyError: Label;
  };

export const NOTICE_BASE_MESSAGES: NoticeBaseMessages = {
  info: "Info",
  success: "Success",
  warning: "Warning",
  error: "Error",
  dismiss: "Dismiss",
  sendAgain: `${WORDS.sendAgain}.`,
  sendAgainIn: `${WORDS.sendAgain} in {time}.`,
  limitReset: WORDS.limitReset,
  resetsIn: `${WORDS.resets} in {time}.`,
  resetsAt: `${WORDS.resets} {when}.`,
};

export const NOTICE_MESSAGES: LabelDefinition<NoticeMessages> = {
  name: "notice",
  shared: ["copy"],
  defaults: { ...NOTICE_BASE_MESSAGES, ...COPY_MESSAGES, copyError: "Copy error" },
};
