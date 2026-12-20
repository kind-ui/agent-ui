<!--
  Shown while there's `markdown` or `onDownloadChat`: a menu of Copy as Markdown, Download as Markdown and Download
  chat, opened by the toolbar button you pass, rendered through UI SDK's `MenuTrigger` so it keeps its place in the
  toolbar's arrow-key order.
-->
<script lang="ts">
  import { MenuTrigger } from "@ui-sdk/svelte/menu";
  import type { ComponentProps, Snippet } from "svelte";
  import {
    KindMenu,
    KindMenuContent,
    KindMenuItem,
    KindMenuItemContent,
  } from "../internal/menu/index.js";
  import { parts } from "./parts.js";

  type Props = ComponentProps<typeof parts.More> & {
    /**
     * The `KindToolbarButton` that opens the menu. Spread the props it's handed onto it:
     * `{#snippet children(props)}<KindToolbarButton {...props} aria-label="More actions" />{/snippet}`.
     */
    children?: Snippet<[Record<string, unknown>]>;
  };

  let { children: button, ...props }: Props = $props();
</script>

<parts.More {...props}>
  {#snippet children({ onAction })}
    {#if button}
      <KindMenu {onAction}>
        <parts.MoreTrigger>
          <MenuTrigger>
            {#snippet render({ props: trigger }: { props: Record<string, unknown> })}{@render button(trigger)}{/snippet}
          </MenuTrigger>
        </parts.MoreTrigger>
        <parts.MoreContent>
          {#snippet children({ items })}
            <!-- Hidden from agents, which use the Message's own `copyMarkdown`, `download` and `downloadChat`. -->
            <KindMenuContent align="start" sideOffset={6} keepMounted data-agent-hidden="">
              {#each items as item (item.value)}
                <KindMenuItem value={item.value} label={item.label}>
                  <KindMenuItemContent label={item.label} />
                </KindMenuItem>
              {/each}
            </KindMenuContent>
          {/snippet}
        </parts.MoreContent>
      </KindMenu>
    {/if}
  {/snippet}
</parts.More>
