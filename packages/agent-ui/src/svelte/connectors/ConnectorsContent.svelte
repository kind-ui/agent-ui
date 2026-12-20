<!-- The menu: UI SDK's `MenuContent` holding the rows unless you pass children. Props go to it. -->
<script lang="ts">
  import type { ConnectorsContentState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps, Snippet } from "svelte";
  import { KindMenuContent } from "../internal/menu/index.js";
  import ConnectorsRows from "./ConnectorsRows.svelte";
  import { parts } from "./parts.js";

  type Props = ComponentProps<typeof KindMenuContent> & {
    /** What the menu holds, from its rows: the rows by default. */
    children?: Snippet<[ConnectorsContentState]>;
  };

  let { children: content, ...props }: Props = $props();
</script>

<parts.Content>
  {#snippet children(state: ConnectorsContentState)}
    <KindMenuContent align="start" sideOffset={6} {...props}>
      {#if content}{@render content(state)}{:else}<ConnectorsRows rows={state.rows} canToggle={state.canToggle} />{/if}
    </KindMenuContent>
  {/snippet}
</parts.Content>
