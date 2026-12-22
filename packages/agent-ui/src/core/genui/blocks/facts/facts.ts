import { type SlotDefinition, selects } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { definePrimitive } from "../../../define-primitive.js";
import { cached } from "../../../memo.js";

/** One fact: what it is and its value, like "Weight" and "1.2 kg". */
export type Fact = {
  label: string;
  value: string;
  /** A short line under the value, like where it comes from or what it's measured against. */
  hint?: string;
};

export type FactsOptions = {
  /** The facts, in order. Keep each one's object while it doesn't change, so its row doesn't render again. */
  items?: Fact[];
  /**
   * How many columns the facts flow into: 1 or 2. Two fall back to one where the list is narrower than 28rem.
   * Anything else reads as 1.
   * @default 1
   */
  columns?: number;
};

export type FactsState = {
  /** The `items` option, `[]` without one. */
  items: Fact[];
  /** Each fact by its index, so a row hears only about its own fact. */
  facts: Record<string, Fact>;
  /** 1 or 2. */
  columns: 1 | 2;
};

type FactsApi = Record<never, never>;
type ItemProps = { value: string };
type ItemPartProps = { value?: string };

type Slot<
  Props extends object = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<FactsState, FactsApi, Props, Public>;
type ItemSlot<Public extends object = Record<never, never>> = Slot<ItemPartProps & BaseSlotProps, Public>;

type FactsSlots = {
  root: Slot<BaseSlotProps, { items: Fact[] }>;
  item: Slot<ItemProps & BaseSlotProps>;
  label: ItemSlot<{ label: string }>;
  value: ItemSlot<{ value: string }>;
  hint: ItemSlot<{ hint: string }>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type FactsPrimitive = ReturnType<
  typeof definePrimitive<FactsOptions, FactsState, FactsApi, FactsSlots>
>;

const noItems: Fact[] = [];
const noFact: Fact = { label: "", value: "" };
// Own keys only, so an item `value` like "constructor" doesn't find `Object`'s.
const factAt = ({ facts }: FactsState, key: string) =>
  Object.hasOwn(facts, key) ? (facts[key] as Fact) : noFact;
const fromItem = { value: { kind: "string", from: "item" } } as const;
const byIndex = new WeakMap<Fact[], Record<string, Fact>>();

const own = selects<FactsState, FactsApi, ItemPartProps>({
  facts: ({ key }) => [key],
  items: [],
});

const presentation = ({ items = noItems, columns }: FactsOptions): FactsState => ({
  items,
  facts: cached(byIndex, items, () => Object.fromEntries(items.map((fact, index) => [String(index), fact]))),
  columns: columns === 2 ? 2 : 1,
});

export const factsPrimitive: FactsPrimitive = definePrimitive<FactsOptions, FactsState, FactsApi, FactsSlots>(
  {
    name: "kind-facts",
    options: { items: "value", columns: "number" },
    state: presentation,
    sync: presentation,
    api: () => ({}),
    slots: (slot) => ({
      root: slot<BaseSlotProps, { items: Fact[] }>({
        state: (state) => ({ items: state.items }),
        attrs: (state) => ({ "data-columns": String(state.columns) }),
      }),
      item: slot<ItemProps & BaseSlotProps>({ props: { value: "string" }, selects: own }),
      label: slot<ItemPartProps & BaseSlotProps, { label: string }>({
        props: fromItem,
        selects: own,
        state: (state, { key }) => ({ label: factAt(state, key).label }),
      }),
      value: slot<ItemPartProps & BaseSlotProps, { value: string }>({
        props: fromItem,
        selects: own,
        state: (state, { key }) => ({ value: factAt(state, key).value }),
      }),
      hint: slot<ItemPartProps & BaseSlotProps, { hint: string }>({
        props: fromItem,
        selects: own,
        present: (state, { key }) => !!factAt(state, key).hint,
        state: (state, { key }) => ({ hint: factAt(state, key).hint ?? "" }),
      }),
    }),
  },
);
