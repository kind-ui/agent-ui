<!--
  A button that shows the chosen model and its icon, and opens a searchable list of models grouped by provider, with
  footer `actions`. Models can be pinned and the recent ones remembered, and `providerRail` adds a rail that narrows the
  list by provider. Any `children` replace the trigger and the list.
-->
<script lang="ts">
  import type { ModelSelectorSelection, PickerRow } from "@kind-ui/agent-ui/core";
  import type { ComponentProps, Snippet } from "svelte";
  import type { PickerFooterAction } from "../picker/index.js";
  import PickerTrigger from "../picker/PickerTrigger.svelte";
  import { type PickerParts, setPickerConfig } from "../picker/parts.js";
  import type { ModelSelectorModel } from "./index.js";
  import ModelSelectorContent from "./ModelSelectorContent.svelte";
  import ModelSelectorPin from "./ModelSelectorPin.svelte";
  import ModelSelectorVirtualRows from "./ModelSelectorVirtualRows.svelte";
  import { parts } from "./parts.js";

  type RootProps = ComponentProps<typeof parts.Root>;
  type Props = {
    [K in keyof RootProps as K extends "multiple" | "value" | "defaultValue" | "onValueChange"
      ? never
      : K]: RootProps[K];
  } & ModelSelectorSelection & {
    models?: ModelSelectorModel[];
    actions?: PickerFooterAction[];
    children?: Snippet;
  };

  let {
    value = $bindable(),
    open = $bindable(),
    favorites = $bindable(),
    recents = $bindable(),
    children,
    onValueChange,
    ...props
  }: Props = $props();
  // Its parts are Picker's, with state the picker parts never read.
  setPickerConfig({ parts: parts as unknown as PickerParts, trailing, virtual: ModelSelectorVirtualRows });
</script>

{#snippet trailing(row: PickerRow)}
  {#if row.kind === "item" && !row.opens}<ModelSelectorPin value={row.option.value} />{/if}
{/snippet}

<parts.Root bind:value bind:open bind:favorites bind:recents {...props} onValueChange={onValueChange as RootProps["onValueChange"]}>
  {#if children}{@render children()}{:else}<PickerTrigger /><ModelSelectorContent />{/if}
</parts.Root>
