<!--
  One button for the model and its effort that opens one menu: your toggles, then Model,
  Effort and Context window, each a submenu showing its value, then your own choices. Any `children` replace the
  trigger and the content, inside UI SDK Menu.
-->
<script lang="ts">
  import type { MenuPartState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps, Snippet } from "svelte";
  import { KindMenu } from "../internal/menu/index.js";
  import type { SettingsMenuSetting } from "../settings-menu/index.js";
  import type { ModelControlAction, ModelControlModel } from "./index.js";
  import ModelControlContent from "./ModelControlContent.svelte";
  import ModelControlTrigger from "./ModelControlTrigger.svelte";
  import { parts } from "./parts.js";

  type RootProps = ComponentProps<typeof parts.Root>;
  type Props = {
    [K in keyof RootProps as K extends "children" | "models" | "actions" | "settings" ? never : K]: RootProps[K];
  } & {
    models?: ModelControlModel[];
    /** Items after the models, like "Manage models". */
    actions?: ModelControlAction[];
    /** More rows: toggles before Model, choices after Context window. */
    settings?: SettingsMenuSetting[];
    children?: Snippet;
  };

  let {
    open = $bindable(),
    values = $bindable(),
    model = $bindable(),
    effort = $bindable(),
    contextWindow = $bindable(),
    openRow = $bindable(),
    children: content,
    ...props
  }: Props = $props();
</script>

<parts.Root bind:open bind:values bind:model bind:effort bind:contextWindow bind:openRow {...props}>
  <!-- Part state can't be spread, so each key Menu takes is read by name. -->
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
      {#if content}{@render content()}{:else}<ModelControlTrigger /><ModelControlContent />{/if}
    </KindMenu>
  {/snippet}
</parts.Root>
