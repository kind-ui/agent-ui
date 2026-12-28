<!--
  A button that shows the chosen item and opens a searchable list of them, with groups, two-line rows, pages,
  shortcuts, toggles and footer actions. With `popup="dialog"` and `onSelect` it's a command palette. Any `children`
  replace the trigger and the list, so a palette opened by a shortcut can leave the trigger out.
-->
<script lang="ts">
  import type { ComponentProps, Snippet } from "svelte";
  import type { PickerChoice, PickerFooterAction } from "./index.js";
  import PickerBackdrop from "./PickerBackdrop.svelte";
  import PickerContent from "./PickerContent.svelte";
  import PickerTrigger from "./PickerTrigger.svelte";
  import { parts, setPickerConfig } from "./parts.js";

  type Props = ComponentProps<typeof parts.Root> & {
    items?: PickerChoice[];
    actions?: PickerFooterAction[];
    children?: Snippet;
  };

  let { value = $bindable(), open = $bindable(), query = $bindable(), children, ...props }: Props = $props();
  setPickerConfig({ parts });
</script>

<parts.Root bind:value bind:open bind:query {...props}>
  {#if children}{@render children()}{:else}<PickerTrigger /><PickerBackdrop /><PickerContent />{/if}
</parts.Root>
