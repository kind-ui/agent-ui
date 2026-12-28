"use client";

import { readAloudPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";

const parts = createParts(readAloudPrimitive, {
  root: "div",
  toggle: "button",
  bar: "div",
  pause: "button",
  speed: "button",
});

export type ReadAloudProps = ComponentProps<typeof parts.Root>;
export type ReadAloudToggleProps = ComponentProps<typeof parts.Toggle>;
export type ReadAloudBarProps = ComponentProps<typeof parts.Bar>;
export type ReadAloudPauseProps = ComponentProps<typeof parts.Pause>;
export type ReadAloudSpeedProps = ComponentProps<typeof parts.Speed>;

const toggleLabel: NonNullable<ReadAloudToggleProps["children"]> = ({ label }) => label;
const pauseLabel: NonNullable<ReadAloudPauseProps["children"]> = ({ label }) => label;
const speedText: NonNullable<ReadAloudSpeedProps["children"]> = ({ text }) => text;

/** Reads the text, or stops. "Read aloud", then "Stop reading", unless you pass children. */
export function ReadAloudToggle({ children = toggleLabel, ...props }: ReadAloudToggleProps) {
  return <parts.Toggle {...props}>{children}</parts.Toggle>;
}

/** Pauses, or goes on. "Pause", then "Resume", unless you pass children. */
export function ReadAloudPause({ children = pauseLabel, ...props }: ReadAloudPauseProps) {
  return <parts.Pause {...props}>{children}</parts.Pause>;
}

/** Steps through the speeds. The speed, like "1.5×", unless you pass children. */
export function ReadAloudSpeed({ children = speedText, ...props }: ReadAloudSpeedProps) {
  return <parts.Speed {...props}>{children}</parts.Speed>;
}

const DEFAULT_BAR = (
  <>
    <ReadAloudPause />
    <ReadAloudSpeed />
  </>
);

/** The controls shown while it reads: Pause and the speed, unless you pass children. */
export function ReadAloudBar({ children = DEFAULT_BAR, ...props }: ReadAloudBarProps) {
  return <parts.Bar {...props}>{children}</parts.Bar>;
}

// Shared, so an update doesn't render the default parts' wrappers again.
const DEFAULT_PARTS = (
  <>
    <ReadAloudToggle />
    <ReadAloudBar />
  </>
);

/**
 * A Read aloud button that reads `text` through the `speech` you pass, and, while it reads, Pause and the speed. Any
 * `children` replace the button and the bar.
 */
export function ReadAloud({ children = DEFAULT_PARTS, ...props }: ReadAloudProps) {
  return <parts.Root {...props}>{children}</parts.Root>;
}
