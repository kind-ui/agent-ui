"use client";

import { thinkingIndicatorPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";

const parts = createParts(thinkingIndicatorPrimitive, {
  root: "span",
  label: "span",
  dots: "span",
  dot: "span",
});

export type ThinkingIndicatorProps = ComponentProps<typeof parts.Root>;

/**
 * A polite status: three flowing dots, then its `label`, "Thinking…" by default. Any `children`, an icon of yours or
 * `ThinkingIndicatorDots` and `ThinkingIndicatorLabel` among them, replace these; the status keeps `label` as its name.
 */
export function ThinkingIndicator({ children, ...props }: ThinkingIndicatorProps) {
  return (
    <parts.Root {...props}>
      {children !== undefined ? (
        children
      ) : (
        <>
          <ThinkingIndicatorDots />
          <ThinkingIndicatorLabel />
        </>
      )}
    </parts.Root>
  );
}

export type ThinkingIndicatorDotsProps = ComponentProps<typeof parts.Dots>;

/** The three flowing dots, unless you pass `children`. */
export function ThinkingIndicatorDots({ children, ...props }: ThinkingIndicatorDotsProps) {
  return (
    <parts.Dots {...props}>
      {children !== undefined ? (
        children
      ) : (
        <>
          <parts.Dot />
          <parts.Dot />
          <parts.Dot />
        </>
      )}
    </parts.Dots>
  );
}

export const ThinkingIndicatorDot = parts.Dot;

export type ThinkingIndicatorLabelProps = ComponentProps<typeof parts.Label>;
const DEFAULT_LABEL_CHILDREN: ThinkingIndicatorLabelProps["children"] = ({ label }) => label;

/** The indicator's words: its `label`, unless you pass `children`. */
export function ThinkingIndicatorLabel({
  children = DEFAULT_LABEL_CHILDREN,
  ...props
}: ThinkingIndicatorLabelProps) {
  return <parts.Label {...props}>{children}</parts.Label>;
}
