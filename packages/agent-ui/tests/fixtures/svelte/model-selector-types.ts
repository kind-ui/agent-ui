import type { ComponentProps } from "svelte";
import type { ModelSelector } from "../../../src/svelte/model-selector/index.js";

type Props = ComponentProps<typeof ModelSelector>;

export const scalar = {
  defaultValue: "a",
  onValueChange: (value) => value.toUpperCase(),
} satisfies Props;

export const multiple = {
  multiple: true,
  defaultValue: ["a"],
  onValueChange: (value) => value.join(),
} satisfies Props;

// @ts-expect-error An array requires multiple selection.
export const arrayWithoutMultiple = { value: ["a"] } satisfies Props;
