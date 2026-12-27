<!-- The menu that copies the table in a format. Hidden from agents, which use the table's own `copy`. -->
<script lang="ts">
  import type { MarkdownTableFormatRow, MenuPartState, MenuTriggerState } from "@kind-ui/agent-ui/core";
  import { MenuTrigger } from "@ui-sdk/svelte/menu";
  import { KindMenu, KindMenuContent, KindMenuItem, KindMenuItemContent } from "../internal/menu/index.js";
  import { parts } from "./parts.js";
</script>

<parts.Formats>
  <!-- Part state can't be spread, so each key Menu takes is read by name. -->
  {#snippet children(menu: MenuPartState)}
    <KindMenu
      controller={menu.controller}
      presentation={menu.presentation}
      open={menu.open}
      onOpenChange={menu.onOpenChange}
      onAction={menu.onAction}
    >
      <parts.FormatsTrigger>
        {#snippet children(trigger: MenuTriggerState)}
          <MenuTrigger
            aria-label={trigger["aria-label"]}
            data-kind-icon-button={trigger["data-kind-icon-button"]}
            data-kind-size="sm"
            data-agent-hidden=""
          >
            <span data-menu-trigger-icon="" aria-hidden="true"></span>
          </MenuTrigger>
        {/snippet}
      </parts.FormatsTrigger
      ><parts.FormatsContent>
        {#snippet children({ rows }: { rows: MarkdownTableFormatRow[] })}
          <KindMenuContent align="end" sideOffset={6} data-agent-hidden="">
            {#each rows as { value, label } (value)}<KindMenuItem {value} {label}
                ><KindMenuItemContent {label} /></KindMenuItem
              >{/each}
          </KindMenuContent>
        {/snippet}
      </parts.FormatsContent>
    </KindMenu>
  {/snippet}
</parts.Formats>
