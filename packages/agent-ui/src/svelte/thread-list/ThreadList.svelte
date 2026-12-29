<!--
  The threads as a navigation grid, grouped by pinned, the host's groups and date, or by what each run needs from the
  person with `groupBy="status"`, with New chat above and one menu of Rename, Pin, Share, Archive and Delete for every
  row. Any `children` replace the default parts.
-->
<script lang="ts">
  import { HoverCard } from "@ui-sdk/svelte/hover-card";
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import ThreadListDialog from "./ThreadListDialog.svelte";
  import ThreadListEmpty from "./ThreadListEmpty.svelte";
  import ThreadListEnd from "./ThreadListEnd.svelte";
  import ThreadListGrid from "./ThreadListGrid.svelte";
  import ThreadListInstructions from "./ThreadListInstructions.svelte";
  import ThreadListMenu from "./ThreadListMenu.svelte";
  import ThreadListNew from "./ThreadListNew.svelte";
  import ThreadListPreviewCard from "./ThreadListPreviewCard.svelte";

  type RootProps = ComponentProps<typeof parts.Root>;

  let { collapsedGroups = $bindable(), children: content, ...props }: RootProps = $props();
</script>

<parts.Root bind:collapsedGroups {...props}>
  {#snippet children(state: Parameters<NonNullable<RootProps["children"]>>[0])}
    <!-- Around the whole list: a trigger outside its Hover Card renders unconnected on the server, so hydration would
         replace its link. -->
    <HoverCard controller={state.controller} disabled={state.disabled}
      >{#if content}{@render content(state)}{:else}
        <ThreadListNew
        /><ThreadListEmpty
        /><parts.Viewport>
          <ThreadListGrid
          /><ThreadListEnd />
        </parts.Viewport
        ><ThreadListMenu
        /><ThreadListDialog
        /><ThreadListInstructions
        /><ThreadListPreviewCard />
      {/if}</HoverCard
    >
  {/snippet}
</parts.Root>
