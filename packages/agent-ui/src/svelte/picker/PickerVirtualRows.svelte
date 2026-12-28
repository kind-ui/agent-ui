<!-- Only the rows near view render, each placed where it sits in the whole list, which the `rows` part is as tall as. -->
<script lang="ts">
  import type { PickerVirtualSection } from "@kind-ui/agent-ui/core";
  import { KindCommandGroup, KindCommandSeparator } from "../internal/command/index.js";
  import PickerRowItem from "./PickerRowItem.svelte";
  import { pickerConfig } from "./parts.js";

  const { parts } = pickerConfig();
</script>

{#if parts.Rows}
  <parts.Rows>
    {#snippet children(state: { sections: PickerVirtualSection[] })}
      {#each state.sections as section (section.key)}
        {#if section.separatorStart !== undefined}<KindCommandSeparator
            style={`top: ${section.separatorStart}px`}
          />{/if}<KindCommandGroup aria-label={section.label}>
          {#if section.labelStart !== undefined}<span
              data-picker-virtual-label=""
              aria-hidden="true"
              style={`top: ${section.labelStart}px`}>{section.label}</span
            >{/if}{#each section.rows as { row, start, position } (row.option.value)}
            <PickerRowItem {row} index={position} style={`top: ${start}px`} />
          {/each}
        </KindCommandGroup>
      {/each}
    {/snippet}
  </parts.Rows>
{/if}
