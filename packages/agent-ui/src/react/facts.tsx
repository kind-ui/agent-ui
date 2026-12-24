"use client";

import { factsPrimitive } from "@kind-ui/agent-ui/experimental/genui/facts";
import { createParts } from "@ui-sdk/react/primitive";
import type { ComponentProps } from "react";

const parts = createParts(factsPrimitive, { root: "dl", item: "div", label: "dt", value: "dd", hint: "dd" });

export type FactsProps = ComponentProps<typeof parts.Root>;

/** Facts as a description list: each label beside its value. Any `children` replace the default items. */
export function Facts({
  children = ({ items }) => items.map((_, index) => <FactsItem key={index} value={String(index)} />),
  ...props
}: FactsProps) {
  return <parts.Root {...props}>{children}</parts.Root>;
}

export type FactsItemProps = ComponentProps<typeof parts.Item>;

/** The fact at index `value`. Without children, it shows its label, value and hint. */
export function FactsItem({ children = DEFAULT_ITEM_PARTS, ...props }: FactsItemProps) {
  return <parts.Item {...props}>{children}</parts.Item>;
}

export type FactsLabelProps = ComponentProps<typeof parts.Label>;

/** The fact's `label`, unless you pass children. */
export function FactsLabel({ children = ({ label }) => label, ...props }: FactsLabelProps) {
  return <parts.Label {...props}>{children}</parts.Label>;
}

export type FactsValueProps = ComponentProps<typeof parts.Value>;

/** The fact's `value`, unless you pass children. */
export function FactsValue({ children = ({ value }) => value, ...props }: FactsValueProps) {
  return <parts.Value {...props}>{children}</parts.Value>;
}

export type FactsHintProps = ComponentProps<typeof parts.Hint>;

/** The fact's `hint`, unless you pass children. Rendered only with a `hint`. */
export function FactsHint({ children = ({ hint }) => hint, ...props }: FactsHintProps) {
  return <parts.Hint {...props}>{children}</parts.Hint>;
}

// Shared, so a new fact doesn't render the default parts' wrappers of the others again.
const DEFAULT_ITEM_PARTS = (
  <>
    <FactsLabel />
    <FactsValue />
    <FactsHint />
  </>
);
