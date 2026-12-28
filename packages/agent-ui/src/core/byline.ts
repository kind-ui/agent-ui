import { timeLabel } from "./time.js";

/** Who did something and when, from host data. */
export type Byline = { by?: string | undefined; at?: string | undefined };

/**
 * "Alex · Nov 17, 2026, 10:02 AM": who, then when as an absolute date and time in `timeZone`, so server markup and
 * the browser agree. Empty when neither is known.
 */
export const bylineText = ({ by, at }: Byline, timeZone?: string): string =>
  [by, at && timeLabel(at, { ...(timeZone && { timeZone }) })].filter(Boolean).join(" · ");
