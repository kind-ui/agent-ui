import { readAloudPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { type Component, defineComponent, h, type Slots } from "vue";

const parts = createParts(readAloudPrimitive, {
  root: "div",
  toggle: "button",
  bar: "div",
  pause: "button",
  speed: "button",
});

function withDefault<C extends Component>(part: C, name: string, fallback: (scope: never) => unknown): C {
  const Part = defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => h(part, attrs, { ...slots, default: slots.default ?? fallback } as Slots);
    },
  });
  return Part as unknown as C;
}

/** Reads the text, or stops. "Read aloud", then "Stop reading", unless you fill its slot. */
export const ReadAloudToggle = withDefault(
  parts.Toggle,
  "ReadAloudToggle",
  ({ state }: { state: { label: string } }) => state.label,
);

/** Pauses, or goes on. "Pause", then "Resume", unless you fill its slot. */
export const ReadAloudPause = withDefault(
  parts.Pause,
  "ReadAloudPause",
  ({ state }: { state: { label: string } }) => state.label,
);

/** Steps through the speeds. The speed, like "1.5×", unless you fill its slot. */
export const ReadAloudSpeed = withDefault(
  parts.Speed,
  "ReadAloudSpeed",
  ({ state }: { state: { text: string } }) => state.text,
);

/** The controls shown while it reads: Pause and the speed, unless you fill its slot. */
export const ReadAloudBar = withDefault(parts.Bar, "ReadAloudBar", () => [
  h(ReadAloudPause),
  h(ReadAloudSpeed),
]);

/**
 * A Read aloud button that reads `text` through the `speech` you pass, and, while it reads, Pause and the speed. A
 * default slot replaces the button and the bar.
 */
export const ReadAloud = withDefault(parts.Root, "ReadAloud", () => [h(ReadAloudToggle), h(ReadAloudBar)]);
