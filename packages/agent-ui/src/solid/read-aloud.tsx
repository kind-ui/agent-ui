import { readAloudPrimitive } from "@kind-ui/agent-ui/core";
import type { ComponentProps, JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { omit } from "solid-js";

const parts = createParts(readAloudPrimitive, {
  root: "div",
  toggle: "button",
  bar: "div",
  pause: "button",
  speed: "button",
});

export type ReadAloudProps = Omit<ComponentProps<typeof parts.Root>, "children"> & { children?: JSX.Element };
export type ReadAloudToggleProps = ComponentProps<typeof parts.Toggle>;
export type ReadAloudBarProps = ComponentProps<typeof parts.Bar>;
export type ReadAloudPauseProps = ComponentProps<typeof parts.Pause>;
export type ReadAloudSpeedProps = ComponentProps<typeof parts.Speed>;

/** Reads the text, or stops. "Read aloud", then "Stop reading", unless you pass children. */
export function ReadAloudToggle(props: ReadAloudToggleProps) {
  return (
    <parts.Toggle {...omit(props, "children")}>
      {props.children ?? ((state: { label: string }) => state.label)}
    </parts.Toggle>
  );
}

/** Pauses, or goes on. "Pause", then "Resume", unless you pass children. */
export function ReadAloudPause(props: ReadAloudPauseProps) {
  return (
    <parts.Pause {...omit(props, "children")}>
      {props.children ?? ((state: { label: string }) => state.label)}
    </parts.Pause>
  );
}

/** Steps through the speeds. The speed, like "1.5×", unless you pass children. */
export function ReadAloudSpeed(props: ReadAloudSpeedProps) {
  return (
    <parts.Speed {...omit(props, "children")}>
      {props.children ?? ((state: { text: string }) => state.text)}
    </parts.Speed>
  );
}

/** The controls shown while it reads: Pause and the speed, unless you pass children. */
export function ReadAloudBar(props: ReadAloudBarProps) {
  return (
    <parts.Bar {...omit(props, "children")}>
      {props.children ?? (
        <>
          <ReadAloudPause />
          <ReadAloudSpeed />
        </>
      )}
    </parts.Bar>
  );
}

/**
 * A Read aloud button that reads `text` through the `speech` you pass, and, while it reads, Pause and the speed. Any
 * `children` replace the button and the bar.
 */
export function ReadAloud(props: ReadAloudProps) {
  return (
    <parts.Root {...omit(props, "children")}>
      {props.children ?? (
        <>
          <ReadAloudToggle />
          <ReadAloudBar />
        </>
      )}
    </parts.Root>
  );
}
