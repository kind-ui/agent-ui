import { thinkingIndicatorPrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { omit } from "solid-js";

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
export function ThinkingIndicator(props: ThinkingIndicatorProps) {
  const rest = omit(props, "children");
  return (
    <parts.Root {...rest}>
      {(() => {
        const children = props.children;
        return children !== undefined ? (
          children
        ) : (
          <>
            <ThinkingIndicatorDots />
            <ThinkingIndicatorLabel />
          </>
        );
      })()}
    </parts.Root>
  );
}

export type ThinkingIndicatorDotsProps = ComponentProps<typeof parts.Dots>;

/** The three flowing dots, unless you pass `children`. */
export function ThinkingIndicatorDots(props: ThinkingIndicatorDotsProps) {
  const rest = omit(props, "children");
  return (
    <parts.Dots {...rest}>
      {(() => {
        const children = props.children;
        return children !== undefined ? (
          children
        ) : (
          <>
            <parts.Dot />
            <parts.Dot />
            <parts.Dot />
          </>
        );
      })()}
    </parts.Dots>
  );
}

export const ThinkingIndicatorDot = parts.Dot;

export type ThinkingIndicatorLabelProps = ComponentProps<typeof parts.Label>;

/** The indicator's words: its `label`, unless you pass `children`. */
export function ThinkingIndicatorLabel(props: ThinkingIndicatorLabelProps) {
  return <parts.Label {...props}>{props.children ?? ((state) => state.label)}</parts.Label>;
}
