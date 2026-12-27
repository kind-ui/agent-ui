import type { Label, LabelDefinition } from "../messages.js";
import { NOTICE_BASE_MESSAGES, type NoticeBaseMessages } from "../notice/messages.js";

/** Guardrail Notice's words (`messages.guardrailNotice`), over the ones it shares with Notice (`messages.notice`). */
export type GuardrailNoticeMessages = NoticeBaseMessages & {
  /** The title while `blocking`, without a `label`. */
  blocked: Label;
  /** The title otherwise, without a `label`. */
  filtered: Label;
  /** Shows and hides the `detail`. */
  why: Label;
};

export const GUARDRAIL_NOTICE_MESSAGES: LabelDefinition<GuardrailNoticeMessages> = {
  name: "guardrailNotice",
  shared: ["notice"],
  defaults: {
    ...NOTICE_BASE_MESSAGES,
    blocked: "Response blocked",
    filtered: "Response filtered",
    why: "Why?",
  },
};
