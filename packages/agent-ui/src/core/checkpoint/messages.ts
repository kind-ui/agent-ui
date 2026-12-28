import type { Label, LabelDefinition } from "../messages.js";

/** Checkpoint's fallback reason when Restore is unavailable (`messages.checkpoint`). */
export type CheckpointMessages = { restoreUnavailable: Label };

export const CHECKPOINT_MESSAGES = {
  name: "checkpoint",
  defaults: { restoreUnavailable: "Restore unavailable" },
} satisfies LabelDefinition<CheckpointMessages>;
