<!-- Opens the menu: UI SDK's `MenuTrigger`, named by the `label`, showing a plus unless you pass children. -->
<script lang="ts">
  import type { AddMenuTriggerState } from "@kind-ui/agent-ui/core";
  import type { MenuTriggerState } from "@ui-sdk/core/menu";
  import { MenuTrigger } from "@ui-sdk/svelte/menu";
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children: content, controller, focusableWhenDisabled, payload, shortcut, ...props }: ComponentProps<typeof MenuTrigger> = $props();
</script>

{#snippet body(state: MenuTriggerState)}
  {#if content}{@render content(state)}{:else}<span data-menu-trigger-icon="" aria-hidden="true"></span>{/if}
{/snippet}

<parts.Trigger>
  {#snippet children(trigger: AddMenuTriggerState)}
    {#if trigger.direct}<parts.Direct {...props} id={props.id ?? undefined} {focusableWhenDisabled} {shortcut} children={body} />{:else}<MenuTrigger
        aria-label={trigger["aria-label"]}
        disabled={trigger.disabled}
        data-kind-trigger={trigger["data-kind-trigger"]}
        data-kind-icon-button={trigger["data-kind-icon-button"]}
        data-agent-hidden=""
        {controller}
        {focusableWhenDisabled}
        {payload}
        {shortcut}
        {...props}
        children={body}
      />{/if}
  {/snippet}
</parts.Trigger>
