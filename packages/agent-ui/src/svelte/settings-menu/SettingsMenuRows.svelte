<!--
  The rows: a switch for each toggle, and for each choice a submenu showing its value, holding its options under their
  group labels and any actions after them. Model Control draws its rows with it too.
-->
<script lang="ts">
  import type { SettingsMenuContentState, SettingsMenuRow } from "@kind-ui/agent-ui/core";
  import { MenuItemIndicator } from "@ui-sdk/svelte/menu";
  import {
    KindMenuCheckboxItem,
    KindMenuGroup,
    KindMenuGroupLabel,
    KindMenuItem,
    KindMenuItemContent,
    KindMenuItemIndicator,
    KindMenuRadioGroup,
    KindMenuRadioItem,
    KindMenuSeparator,
    KindMenuSub,
    KindMenuSubContent,
    KindMenuSubTrigger,
  } from "../internal/menu/index.js";
  import { Kbd } from "../kbd/index.js";

  type ChoiceRow = Extract<SettingsMenuRow, { type: "choice" }>;
  type Icon = import("svelte").ComponentProps<typeof KindMenuItemContent>["icon"];

  type RowOptions = Pick<SettingsMenuContentState, "actions" | "onOpenRow" | "openRow" | "shortcuts">;
  let { rows, notes, options }: { rows: SettingsMenuRow[]; notes?: string[]; options?: RowOptions } = $props();

  // The primitive owns each value: a Svelte component keeps a change to a prop that isn't bound, so each is bound
  // to a setter that keeps nothing, and the new value arrives with the rows.
  const keep = () => {};
</script>

<!-- A choice's options in one radio group, under their group labels, then its `more` submenu and its actions. -->
{#snippet choices(row: ChoiceRow)}
  <KindMenuRadioGroup name={row.id} bind:value={() => row.value ?? null, keep}>
    {#each row.groups as group, index (index)}
      {#if group.label === undefined}
        {@render radios(group.options)}
      {:else}
        <!-- A labelled group sits inside the one radio group, which UI SDK keys by the setting's `id`. -->
        <KindMenuGroup>
          <KindMenuGroupLabel>{group.label}</KindMenuGroupLabel
          >{@render radios(group.options)}
        </KindMenuGroup>
      {/if}
    {/each}
  </KindMenuRadioGroup
  >{#if row.more}
    <KindMenuSub>
      <KindMenuSubTrigger>
        <KindMenuItemContent label={row.more.label} /><span data-menu-chevron=""></span>
      </KindMenuSubTrigger
      ><KindMenuSubContent
        ><!-- Its own menu, so its radio group takes the setting's name too. --><KindMenuRadioGroup
          name={row.id}
          bind:value={() => row.value ?? null, keep}>{@render radios(row.more.options)}</KindMenuRadioGroup
        ></KindMenuSubContent
      >
    </KindMenuSub>
  {/if}{#if row.actions.length}<KindMenuSeparator />{/if}{#each row.actions as action (action.value)}
    <KindMenuItem value={action.value} label={action.label} disabled={!!row.lockedReason}>
      <KindMenuItemContent icon={action.icon as Icon} label={action.label} />
    </KindMenuItem>
  {/each}
{/snippet}

{#snippet radios(options: ChoiceRow["groups"][number]["options"])}
  {#each options as option (option.value)}
    <KindMenuRadioItem value={option.value} label={option.label} disabled={option.disabled ?? false}
      data-settings-reason={option.disabled && option.disabledReason ? "" : undefined}>
      <KindMenuItemIndicator keepMounted><span data-menu-check="" aria-hidden="true"></span></KindMenuItemIndicator
      ><KindMenuItemContent
        icon={option.icon as Icon}
        badge={option.badge}
        label={option.label}
        description={option.disabled ? option.disabledReason : undefined}
        meta={option.meta}
        metaLabel={option.metaLabel}
      />
    </KindMenuRadioItem>
  {/each}
{/snippet}

{#snippet choice(row: ChoiceRow, hint: { keys: string; aria: string | undefined } | undefined)}
  <KindMenuSubTrigger disabled={!!row.lockedReason} aria-keyshortcuts={hint?.aria} data-settings-reason={row.lockedReason ? "" : undefined}>
    <KindMenuItemContent icon={row.icon as Icon} label={row.label} description={row.lockedReason}
    /><span data-settings-menu-value=""
      >{#each row.options as option (option.value)}<span data-current={option.value === row.value ? "" : undefined}
          >{option.label}</span
        >{/each}</span
    >{#if hint}<Kbd keys={hint.keys} aria-hidden="true" />{/if}<span data-menu-chevron=""></span>
  </KindMenuSubTrigger
  ><KindMenuSubContent data-model-control-row={options?.onOpenRow ? row.id : undefined}>
    {@render choices(row)}
  </KindMenuSubContent>
{/snippet}

{#each rows as row (row.id)}
  {let hint = $derived(options?.shortcuts?.get(row.id))}
  {#if row.type === "toggle"}
    <KindMenuCheckboxItem value={row.id} label={row.label} bind:checked={() => row.checked, keep}
      disabled={!!row.lockedReason} aria-keyshortcuts={hint?.aria} data-settings-reason={row.lockedReason ? "" : undefined}>
      <KindMenuItemContent icon={row.icon as Icon} label={row.label} description={row.lockedReason ?? row.description}
      />{#if hint}<Kbd keys={hint.keys} aria-hidden="true" />{/if}<MenuItemIndicator keepMounted data-menu-switch="" aria-hidden="true"><span data-menu-switch-thumb=""></span></MenuItemIndicator>
    </KindMenuCheckboxItem>
  {:else if options?.onOpenRow}
    <KindMenuSub bind:open={() => options?.openRow === row.id, keep}
      onOpenChange={(open, details) => options?.onOpenRow?.(row.id, open, details)}>
      {@render choice(row, hint)}
    </KindMenuSub>
  {:else}
    <KindMenuSub>{@render choice(row, hint)}</KindMenuSub>
  {/if}
{/each}{#if options?.actions?.length}<KindMenuSeparator />{#each options.actions as action (action.value)}
  <KindMenuItem value={action.value} label={action.label}><KindMenuItemContent icon={action.icon as Icon} label={action.label} /></KindMenuItem>
{/each}{/if}{#if notes?.length}<KindMenuSeparator />{#each notes as note}<span data-menu-note="">{note}</span>{/each}{/if}
