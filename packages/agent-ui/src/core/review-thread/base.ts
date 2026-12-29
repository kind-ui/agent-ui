import type { Label, Translate } from "../messages.js";

/** The words a review thread shows, which Diff's catalog and Review Thread's both hold. */
export type ReviewThreadWords = Record<
  | "comments"
  | "resolved"
  | "resolving"
  | "reopening"
  | "reply"
  | "resolve"
  | "reopen"
  | "edit"
  | "delete"
  | "cancel"
  | "save"
  | "sending",
  Label
>;

/** "Resolving…" or "Reopening…" while one is waiting, "Resolved", else what `other` says. */
export const threadStatus = (
  t: Translate<ReviewThreadWords>,
  { resolving, resolved }: { resolving: boolean | undefined; resolved: boolean },
  other = "",
): string =>
  resolving === true
    ? t("resolving")
    : resolving === false
      ? t("reopening")
      : resolved
        ? t("resolved")
        : other;

/** "Sending…", "Save", or `send` ("Reply", "Comment"): the composer's submit button. */
export const submitText = (
  t: Translate<ReviewThreadWords>,
  { working, editing }: { working: boolean; editing: boolean },
  send: string,
): string => (working ? t("sending") : editing ? t("save") : send);

/** A thread's buttons: the shared small button, `aria-disabled` while it can't act. */
export const threadButton = (variant: string, disabled = false) => ({
  type: "button",
  "data-kind-button": variant,
  "data-kind-size": "sm",
  "aria-disabled": disabled ? "true" : undefined,
});

/** What a key in the composer does: Mod+Enter sends and Escape closes. Cancels the keys it takes. */
export const composerKey = (event: Event): "submit" | "close" | undefined => {
  const key = event as KeyboardEvent;
  if (key.key === "Enter" && (key.metaKey || key.ctrlKey)) {
    key.preventDefault();
    return "submit";
  }
  if (key.key === "Escape") {
    key.preventDefault();
    return "close";
  }
  return undefined;
};

/** The composer's submit button's shortcut. */
export const SUBMIT_SHORTCUT = "Control+Enter Meta+Enter";
