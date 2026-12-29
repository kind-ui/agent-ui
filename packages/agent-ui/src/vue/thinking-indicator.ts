import { thinkingIndicatorPrimitive } from "@kind-ui/agent-ui/core";
import { createParts } from "@ui-sdk/vue/primitive";
import { defineComponent, h } from "vue";

const parts = createParts(thinkingIndicatorPrimitive, {
  root: "span",
  label: "span",
  dots: "span",
  dot: "span",
});

export const ThinkingIndicatorDot = parts.Dot;

/** The three flowing dots, unless you fill the default slot. */
export const ThinkingIndicatorDots = defineComponent({
  name: "ThinkingIndicatorDots",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Dots, attrs, {
        ...slots,
        default: slots.default ?? (() => [h(parts.Dot), h(parts.Dot), h(parts.Dot)]),
      });
  },
}) as unknown as typeof parts.Dots;

/** The indicator's words: its `label`, unless you fill the default slot. */
export const ThinkingIndicatorLabel = defineComponent({
  name: "ThinkingIndicatorLabel",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Label, attrs, {
        ...slots,
        default: slots.default ?? (({ state }: { state: { label: string } }) => state.label),
      });
  },
}) as unknown as typeof parts.Label;

/**
 * A polite status: three flowing dots, then its `label`, "Thinking…" by default. A default slot, an icon of yours or
 * `ThinkingIndicatorDots` and `ThinkingIndicatorLabel` among it, replaces these; the status keeps `label` as its name.
 */
export const ThinkingIndicator = defineComponent({
  name: "ThinkingIndicator",
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    return () =>
      h(parts.Root, attrs, {
        ...slots,
        default: slots.default ?? (() => [h(ThinkingIndicatorDots), h(ThinkingIndicatorLabel)]),
      });
  },
}) as unknown as typeof parts.Root;
