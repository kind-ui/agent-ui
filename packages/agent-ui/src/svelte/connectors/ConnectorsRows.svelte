<!--
  A row per connector: a submenu of switches, "All tools" then each tool, while it's connected, else an item showing
  its status, which signs in when it needs to.
-->
<script lang="ts">
  import type { ConnectorsContentState } from "@kind-ui/agent-ui/core";
  import { MenuItemIndicator } from "@ui-sdk/svelte/menu";
  import {
    KindMenuCheckboxItem,
    KindMenuItem,
    KindMenuItemContent,
    KindMenuSeparator,
    KindMenuSub,
    KindMenuSubContent,
    KindMenuSubTrigger,
  } from "../internal/menu/index.js";

  type Icon = import("svelte").ComponentProps<typeof KindMenuItemContent>["icon"];

  let { rows, canToggle }: ConnectorsContentState = $props();

  const STATUS_MARKS = { connecting: "running", "needs-auth": "warning", error: "error" } as const;

  // The host owns each tool's `enabled`: a Svelte component keeps a change to a prop that isn't bound, so each is
  // bound to a setter that keeps nothing, and the new value arrives with the rows.
  const keep = () => {};
</script>

{#snippet toolSwitch(value: string, label: string, description: string | undefined, checked: boolean)}
  <KindMenuCheckboxItem {value} {label} bind:checked={() => checked, keep} disabled={!canToggle}>
    <KindMenuItemContent {label} {description}
    /><MenuItemIndicator keepMounted data-menu-switch="" aria-hidden="true"><span data-menu-switch-thumb=""></span></MenuItemIndicator>
  </KindMenuCheckboxItem>
{/snippet}

{#each rows as row (row.id)}
  {#if !row.submenu}
    <KindMenuItem value={row.value} label={row.name} disabled={row.disabled}>
      <KindMenuItemContent icon={row.icon as Icon} label={row.name} description={row.error} meta={row.meta}
      />{#if row.status !== "connected"}<span
          data-connectors-status=""
          data-status-mark=""
          data-status={STATUS_MARKS[row.status]}
          aria-hidden="true"
        ></span>{/if}
    </KindMenuItem>
  {:else}
    <KindMenuSub>
      <KindMenuSubTrigger>
        <KindMenuItemContent icon={row.icon as Icon} label={row.name} meta={row.meta} metaLabel={row.metaLabel}
        /><span data-menu-chevron=""></span>
      </KindMenuSubTrigger
      ><KindMenuSubContent
        >{@render toolSwitch(row.value, "All tools", undefined, row.allEnabled)}<KindMenuSeparator
        />{#each row.tools as tool (tool.id)}{@render toolSwitch(
            tool.value,
            tool.name,
            tool.description,
            tool.enabled,
          )}{/each}</KindMenuSubContent
      >
    </KindMenuSub>
  {/if}
{/each}
