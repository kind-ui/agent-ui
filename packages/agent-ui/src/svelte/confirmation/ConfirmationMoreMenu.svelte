<script lang="ts">
  import type { MenuPartState, MenuTriggerState } from "@kind-ui/agent-ui/core";
  import { MenuTrigger } from "@ui-sdk/svelte/menu";
  import type { ComponentProps } from "svelte";
  import { KindMenu, KindMenuContent, KindMenuItem } from "../internal/menu/index.js";
  import { WORDS } from "@kind-ui/agent-ui/core";
  import { moreParts } from "./more-parts.js";

  let { options, disabled, onSelect, ...props }: ComponentProps<typeof moreParts.Root> = $props();
</script>

<moreParts.Root {...props} {options} {disabled} {onSelect}>
  {#snippet children(menu: MenuPartState)}
    <KindMenu
      controller={menu.controller}
      presentation={menu.presentation}
      open={menu.open}
      onOpenChange={menu.onOpenChange}
      onAction={menu.onAction}
      onCheckedChange={menu.onCheckedChange}
      onValueChange={menu.onValueChange}
    >
      <moreParts.Trigger>
        {#snippet children(trigger: MenuTriggerState)}
          <MenuTrigger
            aria-label={trigger["aria-label"]}
            disabled={trigger.disabled}
            data-kind-trigger={trigger["data-kind-trigger"]}
            data-kind-icon-button={trigger["data-kind-icon-button"]}
            data-agent-hidden=""
          >
            {WORDS.moreOptions}
          </MenuTrigger>
        {/snippet}
      </moreParts.Trigger>
      <moreParts.Content>
        <KindMenuContent align="start" sideOffset={6}>
          {#each options as option (option.id)}
            <KindMenuItem value={option.id} label={option.label} disabled={option.disabled}>
              {option.label}
            </KindMenuItem>
          {/each}
        </KindMenuContent>
      </moreParts.Content>
    </KindMenu>
  {/snippet}
</moreParts.Root>
