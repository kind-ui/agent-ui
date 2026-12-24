import { type Fact, factsPrimitive } from "@kind-ui/agent-ui/experimental/genui/facts";
import { createParts } from "@ui-sdk/vue/primitive";
import { type Component, defineComponent, h, type Slot, type VNode } from "vue";

const parts = createParts(factsPrimitive, { root: "dl", item: "div", label: "dt", value: "dd", hint: "dd" });

// Slot state is a proxy that answers reads, so fallbacks read each key they need.
type PartState = { items: Fact[]; label: string; value: string; hint: string };

// A part whose default slot falls back to content built from its state.
function withDefault<C extends Component>(part: C, name: string, fallback: (state: PartState) => unknown) {
  return defineComponent({
    name,
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const fill: Slot = ({ state }) => fallback(state) as VNode[];
      return () => h(part, attrs, { ...slots, default: slots.default ?? fill });
    },
  }) as unknown as C;
}

/** The fact's `label`, unless you fill the default slot. */
export const FactsLabel = withDefault(parts.Label, "FactsLabel", (state) => state.label);

/** The fact's `value`, unless you fill the default slot. */
export const FactsValue = withDefault(parts.Value, "FactsValue", (state) => state.value);

/** The fact's `hint`, unless you fill the default slot. Rendered only with a `hint`. */
export const FactsHint = withDefault(parts.Hint, "FactsHint", (state) => state.hint);

/** The fact at index `value`. Without a default slot, it shows its label, value and hint. */
export const FactsItem = withDefault(parts.Item, "FactsItem", () => [
  h(FactsLabel),
  h(FactsValue),
  h(FactsHint),
]);

/** Facts as a description list: each label beside its value. A default slot replaces the default items. */
export const Facts = withDefault(parts.Root, "Facts", (state) =>
  state.items.map((_, index) => h(FactsItem, { key: index, value: String(index) })),
);
