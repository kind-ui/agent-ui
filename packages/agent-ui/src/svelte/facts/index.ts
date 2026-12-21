import type { ComponentProps } from "svelte";
import Facts from "./Facts.svelte";
import FactsHint from "./FactsHint.svelte";
import FactsItem from "./FactsItem.svelte";
import FactsLabel from "./FactsLabel.svelte";
import FactsValue from "./FactsValue.svelte";

export { Facts, FactsHint, FactsItem, FactsLabel, FactsValue };

export type FactsProps = ComponentProps<typeof Facts>;
export type FactsItemProps = ComponentProps<typeof FactsItem>;
export type FactsLabelProps = ComponentProps<typeof FactsLabel>;
export type FactsValueProps = ComponentProps<typeof FactsValue>;
export type FactsHintProps = ComponentProps<typeof FactsHint>;
