"use client";

import { TimeInput, TimeInputSegment } from "@ui-sdk/react/time-input";
import { withKindClass } from "./kind-class.js";

// TimeInput renders its own segments, so the root styles them.
export const KindTimeInput = withKindClass(
  TimeInput,
  "inline-flex box-border min-h-[var(--kind-control-height-lg)] items-center rounded-[var(--kind-radius-lg)] border border-[var(--kind-color-border)] bg-[var(--kind-color-surface)] px-3 text-[length:var(--kind-text-md)]/5 text-[var(--kind-color-fg)] tabular-nums data-disabled:opacity-[var(--kind-disabled-opacity)] data-invalid:border-[var(--kind-color-danger)] data-readonly:text-[var(--kind-color-muted)] [&_[data-slot=time-input-segment]]:rounded-[var(--kind-radius-sm)] [&_[data-slot=time-input-segment]]:px-px [&_[data-slot=time-input-segment]]:box-content [&_[data-slot=time-input-segment]]:w-[2ch] [&_[data-slot=time-input-segment]]:text-center [&_[data-slot=time-input-segment]]:data-[type=dayPeriod]:w-[2.5ch] [&_[data-slot=time-input-segment]]:outline-hidden [&_[data-slot=time-input-segment]]:focus:bg-[var(--kind-color-selected)] [&_[data-slot=time-input-segment]]:data-empty:text-[var(--kind-color-muted)] [&_[data-slot=time-input-segment]]:m-0 [&_[data-slot=time-input-segment]]:border-0 [&_[data-slot=time-input-segment]]:bg-transparent [&_[data-slot=time-input-segment]]:[font:inherit] [&_[data-slot=time-input-segment]]:text-inherit [&_[data-slot=time-input-segment]]:placeholder:text-[var(--kind-color-muted)]",
  "KindTimeInput",
);
export const KindTimeInputSegment = TimeInputSegment;
