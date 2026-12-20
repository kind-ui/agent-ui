<!--
  Your controls beside Attach, like a Model Control or an Approval Mode, in one row, each a snippet of `items`. When
  the row is too narrow, the ones that don't fit move, from the end, into a popover that "More controls" opens.
-->
<script lang="ts">
  import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/svelte/popover";
  import type { ComponentProps, Snippet } from "svelte";
  import { parts } from "./parts.js";

  type Props = { [K in keyof ComponentProps<typeof parts.Controls> as K extends "count" | "children" ? never : K]: ComponentProps<typeof parts.Controls>[K] };
  let { items, ...props }: Props & { items: Snippet[] } = $props();
</script>

<parts.Controls {...props} count={items.length}>
  {#snippet children({ shown })}
    {#each items.slice(0, shown) as item, index (index)}<span data-composer-control={index}>{@render item()}</span>{/each}
    <Popover>
      <parts.ControlsMore>
        {#snippet children(more)}<PopoverTrigger aria-label={more["aria-label"]} data-kind-icon-button="" data-composer-more="" />{/snippet}
      </parts.ControlsMore>
      <PopoverContent keepMounted side="top" align="end" sideOffset={8} data-kind-popup="" data-composer-controls-menu="">
        {#each items.slice(shown) as item, index (shown + index)}<span data-composer-control={shown + index}
            >{@render item()}</span
          >{/each}
      </PopoverContent>
    </Popover>
  {/snippet}
</parts.Controls>
