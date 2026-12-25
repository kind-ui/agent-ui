<!-- The popover: the rail, the search field and the list, unless you pass children. Focus moves to the search field. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import PickerContent from "../picker/PickerContent.svelte";
  import PickerList from "../picker/PickerList.svelte";
  import PickerNote from "../picker/PickerNote.svelte";
  import ModelSelectorRail from "./ModelSelectorRail.svelte";

  let { children: content, ...props }: ComponentProps<typeof PickerContent> = $props();
</script>

<PickerContent {...props}>
  {#snippet children(state)}
    {#if content}{@render content(state)}{:else}<ModelSelectorRail /><PickerList /><PickerNote />{/if}
  {/snippet}
</PickerContent>
