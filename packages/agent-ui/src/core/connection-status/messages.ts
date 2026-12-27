import type { Label, LabelDefinition } from "../messages.js";

/** Connection Status's words (`messages.connectionStatus`). */
export type ConnectionStatusMessages = {
  connecting: Label;
  reconnecting: Label;
  offline: Label;
  resuming: Label;
  retry: Label;
  /** The countdown to the next try while reconnecting. Gets `{seconds}`. */
  countdown: Label<{ seconds: number }>;
  /** Announced when the connection drops, for `reconnecting` or `offline`. */
  lost: Label;
  /** Announced when it's `online` again. */
  restored: Label;
};

export const CONNECTION_STATUS_MESSAGES: LabelDefinition<ConnectionStatusMessages> = {
  name: "connectionStatus",
  defaults: {
    connecting: "Connecting",
    reconnecting: "Reconnecting",
    offline: "Offline",
    resuming: "Resuming",
    retry: "Retry",
    countdown: "Retrying in {seconds} s",
    lost: "Connection lost",
    restored: "Reconnected",
  },
};
