import { factsPrimitive } from "@kind-ui/agent-ui/experimental/genui/facts";
import type { ComponentProps } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { For, omit } from "solid-js";

const parts = createParts(factsPrimitive, { root: "dl", item: "div", label: "dt", value: "dd", hint: "dd" });

export type FactsProps = ComponentProps<typeof parts.Root>;

/** Facts as a description list: each label beside its value. Any `children` replace the default items. */
export function Facts(props: FactsProps) {
  return (
    <parts.Root {...omit(props, "children")}>
      {props.children ??
        ((state) => (
          <For each={state.items} keyed={false}>
            {(_, index) => <FactsItem value={String(index)} />}
          </For>
        ))}
    </parts.Root>
  );
}

export type FactsItemProps = ComponentProps<typeof parts.Item>;

/** The fact at index `value`. Without children, it shows its label, value and hint. */
export function FactsItem(props: FactsItemProps) {
  return <parts.Item {...omit(props, "children")}>{props.children ?? <DefaultItemParts />}</parts.Item>;
}

export type FactsLabelProps = ComponentProps<typeof parts.Label>;

/** The fact's `label`, unless you pass children. */
export function FactsLabel(props: FactsLabelProps) {
  return <parts.Label {...omit(props, "children")}>{props.children ?? ((state) => state.label)}</parts.Label>;
}

export type FactsValueProps = ComponentProps<typeof parts.Value>;

/** The fact's `value`, unless you pass children. */
export function FactsValue(props: FactsValueProps) {
  return <parts.Value {...omit(props, "children")}>{props.children ?? ((state) => state.value)}</parts.Value>;
}

export type FactsHintProps = ComponentProps<typeof parts.Hint>;

/** The fact's `hint`, unless you pass children. Rendered only with a `hint`. */
export function FactsHint(props: FactsHintProps) {
  return <parts.Hint {...omit(props, "children")}>{props.children ?? ((state) => state.hint)}</parts.Hint>;
}

function DefaultItemParts() {
  return (
    <>
      <FactsLabel />
      <FactsValue />
      <FactsHint />
    </>
  );
}
