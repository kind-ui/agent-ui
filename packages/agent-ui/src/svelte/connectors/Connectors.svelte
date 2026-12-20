<!--
  A button showing how many tools are on, which opens a menu of MCP servers: each connected one a submenu of its
  tools' switches, the others their status, with Sign in where it's needed. Any `children` replace the trigger and
  the content, inside UI SDK Menu.
-->
<script lang="ts">
  import type { Connector } from "@kind-ui/agent-ui";
  import type { MenuPartState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps, Snippet } from "svelte";
  import { KindMenu } from "../internal/menu/index.js";
  import ConnectorsContent from "./ConnectorsContent.svelte";
  import ConnectorsTrigger from "./ConnectorsTrigger.svelte";
  import { parts } from "./parts.js";

  type Props = ComponentProps<typeof parts.Root> & {
    /** The connectors, whose `icon`s are image URLs or snippets such as an inline `svg`. */
    connectors?: Connector<string | Snippet>[];
    children?: Snippet;
  };

  let { open = $bindable(), children: content, ...props }: Props = $props();
</script>

<parts.Root bind:open {...props}>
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
      {#if content}{@render content()}{:else}<ConnectorsTrigger /><ConnectorsContent />{/if}
    </KindMenu>
  {/snippet}
</parts.Root>
