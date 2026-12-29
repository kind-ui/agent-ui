<!-- UI SDK Command: the search field, the empty text, and every page of rows unless you pass children. -->
<script lang="ts">
  import type { PickerCommandState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps, Snippet } from "svelte";
  import {
    KindCommand,
    KindCommandEmpty,
    KindCommandInput,
    KindCommandList,
    KindCommandPage,
    KindCommandStatus,
  } from "../internal/command/index.js";
  import PickerSectionRows from "./PickerSectionRows.svelte";
  import PickerVirtualRows from "./PickerVirtualRows.svelte";
  import { type PickerParts, pickerConfig } from "./parts.js";

  type Props = ComponentProps<PickerParts["Command"]> & {
    /** What sits in the list, from the rows: every page by default. */
    children?: Snippet<[PickerCommandState]>;
    /** Attributes and handlers for the search field, like `onkeydown` or `aria-describedby`. Its name and placeholder stay the picker's. */
    searchProps?: Record<string, unknown>;
    /** Shown before the search field, on its line, like a scope chip. */
    searchStart?: Snippet;
    /** Shown after the search field, on its line, like a filter button. */
    searchEnd?: Snippet;
    /** Shown between the search field and the rows, like filter tabs. */
    beforeList?: Snippet;
    /** Shown under the rows, like a line of key hints. */
    footer?: Snippet;
  };

  let { children: rows, searchProps, searchStart, searchEnd, beforeList, footer, ...props }: Props = $props();
  const { parts } = pickerConfig();
</script>

<parts.Command {...props}>
  {#snippet children(state: PickerCommandState)}
    {const virtual = $derived(!rows && parts.Rows ? state.virtual : undefined)}
    {#snippet input()}<KindCommandInput
        aria-keyshortcuts={state.keyshortcuts}
        data-agent-hidden=""
        {...searchProps}
        aria-label={state.label}
        placeholder={state.placeholder}
      />{/snippet}
    <KindCommand {...(virtual ?? state).props}>
      {#if searchStart || searchEnd}<div data-picker-search="">{#if searchStart}<div data-picker-search-start="">{@render searchStart()}</div>{/if}{@render input()}{#if searchEnd}<div data-picker-search-end="">{@render searchEnd()}</div>{/if}</div>{:else}{@render input()}{/if}{#if state.statusText !== undefined}<KindCommandStatus>{state.statusText}</KindCommandStatus>{/if}{#if beforeList}<div data-picker-before-list="">{@render beforeList()}</div>{/if}<KindCommandEmpty
      >{state.emptyText}</KindCommandEmpty
      ><KindCommandList>
        {#if virtual}<PickerVirtualRows />{:else if rows}{@render rows(state)}{:else}
          {#each state.pages as { page, sections } (page ?? "")}
            <KindCommandPage value={page}>
              {#each sections as section, index (section.footer ? "\u0000footer" : (section.label ?? ""))}
                <PickerSectionRows {section} separated={section.footer && index > 0} />
              {/each}
            </KindCommandPage>
          {/each}
        {/if}
      </KindCommandList>{#if footer}<div data-picker-footer="">{@render footer()}</div>{/if}
    </KindCommand>
  {/snippet}
</parts.Command>
