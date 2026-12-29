<!-- Opens the menu: UI SDK's `MenuTrigger`, named by the `label`, the model and the effort. -->
<script lang="ts">
  import type { ModelControlTriggerState } from "@kind-ui/agent-ui/core";
  import { MenuTrigger } from "@ui-sdk/svelte/menu";
  import type { ComponentProps, Snippet } from "svelte";
  import { KindMenuItemIcon } from "../internal/menu/index.js";
  import KindIcon from "../internal/menu/KindIcon.svelte";
  import { Kbd } from "../kbd/index.js";
  import { parts } from "./parts.js";

  type TriggerProps = ComponentProps<typeof MenuTrigger>;
  type Props = { [K in keyof TriggerProps as K extends "children" ? never : K]: TriggerProps[K] } & {
    /** What the button shows: the model's icon and name, then its effort, by default. */
    children?: Snippet<[ModelControlTriggerState]>;
  };

  let { children: content, ...props }: Props = $props();
</script>

<parts.Trigger>
  {#snippet children(trigger: ModelControlTriggerState)}
    <!-- Hidden from agents, which use the Model Control's own actions. -->
    <MenuTrigger
      {...trigger.attributes}
      aria-label={trigger["aria-label"]}
      disabled={trigger.disabled}
      data-kind-trigger={trigger["data-kind-trigger"]}
      data-kind-icon-button={trigger["data-kind-icon-button"]}
      data-agent-hidden=""
      {...props}
    >
      {#if content}{@render content(trigger)}{:else}
        {const icon = $derived(trigger.model.icon as ComponentProps<typeof KindIcon>["icon"] | undefined)}
        {const effort = $derived(trigger.effort)}
        {#if icon !== undefined}
          <KindMenuItemIcon><KindIcon {icon} /></KindMenuItemIcon>
        {/if}{#if trigger.model.harness}<span data-kind-badge="" data-model-control-harness="">{trigger.model.harness}</span>{/if}<span data-model-control-model="">{trigger.model.label}</span
        >{#if effort}{" "}<span data-model-control-effort="">{effort.label}</span>
        {/if}{#if trigger.shortcut}<Kbd keys={trigger.shortcut} aria-hidden="true" />{/if}<span data-menu-chevron=""></span>
      {/if}
    </MenuTrigger>
  {/snippet}
</parts.Trigger>
