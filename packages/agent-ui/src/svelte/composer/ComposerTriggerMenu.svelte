<!--
  Suggests `mentions` after `@` and `commands` after `/` under their groups' headings; choosing one inserts a token.
  A category lists its own items under its name, with Back.
-->
<script lang="ts">
  import type { ComposerTriggerRow, ComposerTriggerSection } from "@kind-ui/agent-ui/core";
  import {
    TriggerMenuGroup,
    TriggerMenuGroupLabel,
    TriggerMenuHint,
    TriggerMenuStatus,
  } from "@ui-sdk/svelte/trigger-menu";
  import type { ComponentProps, Snippet } from "svelte";
  import {
    KindTriggerMenu,
    KindTriggerMenuContent,
    KindTriggerMenuEmpty,
    KindTriggerMenuItem,
    KindTriggerMenuList,
  } from "../internal/trigger-menu/index.js";
  import { parts } from "./parts.js";

  let { renderItem, ...props }: ComponentProps<typeof KindTriggerMenuContent> & {
    renderItem?: Snippet<[ComposerTriggerRow]>;
  } = $props();
</script>

{#snippet item(row: ComposerTriggerRow)}
  <KindTriggerMenuItem value={row.value} label={row.label} aria-label={row.label} title={row.description}>
    {#if renderItem}{@render renderItem(row)}{:else}<span data-composer-trigger-label="">{row.label}</span
      >{#if row.description}<span data-description="">{row.description}</span
      >{/if}{#if row.category}<span data-composer-category="" aria-hidden="true"></span>{/if}{/if}
  </KindTriggerMenuItem>
{/snippet}

<parts.TriggerMenu>
  {#snippet children(menu)}
    <KindTriggerMenu triggers={menu.triggers} editor={menu.editor} controller={menu.controller} onOpenChange={menu.onOpenChange} onSelect={menu.onSelect}>
      <TriggerMenuHint data-composer-trigger-hint="" /><TriggerMenuStatus data-composer-trigger-status="" />
      <KindTriggerMenuContent {...props} data-composer-trigger-popup="">
        <parts.TriggerHeading>
          {#snippet children(heading)}<parts.TriggerBack />{heading.label}{/snippet}
        </parts.TriggerHeading><KindTriggerMenuEmpty>No matches</KindTriggerMenuEmpty
        ><KindTriggerMenuList>
          {#snippet children(state)}
            {#each state.items as (ComposerTriggerRow | ComposerTriggerSection)[] as entry ("type" in entry ? `group:${entry.label}` : entry.value)}
              {#if "type" in entry}
                <TriggerMenuGroup
                  ><TriggerMenuGroupLabel>{entry.label}</TriggerMenuGroupLabel
                  >{#each entry.items as row (row.value)}{@render item(row)}{/each}</TriggerMenuGroup
                >
              {:else}
                {@render item(entry)}
              {/if}
            {/each}
          {/snippet}
        </KindTriggerMenuList>
      </KindTriggerMenuContent>
    </KindTriggerMenu>
  {/snippet}
</parts.TriggerMenu>
