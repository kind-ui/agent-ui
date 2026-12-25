<script lang="ts">
  import { subagentPanelDetails } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { panel, preview } from "./parts.js";

  type RootProps = ComponentProps<typeof panel.Root>;
  type Props = { [K in keyof RootProps as K extends "children" ? never : K]: RootProps[K] } & {
    children?: never;
  };
  const props: Props = $props();
</script>

<panel.Root {...props}>
  <panel.Viewport>
    <panel.List>
      {#snippet children({ items })}
        {#each items as item (item.id)}
          {@const details = subagentPanelDetails(item)}
          <panel.Row value={item.id}>
            <preview.Root {item}>
              <preview.Trigger>
                <preview.Mark
                /><span data-subagent-title="">{item.title}</span><span data-subagent-status="">{details.status}</span>
              </preview.Trigger>
              <preview.Content>
                <strong>{item.title}</strong><p>{details.status}</p>{#if details.model}<p>{details.model}</p>{/if}{#if details.workspace}<p>{details.workspace}</p>{/if}{#if details.summary}<p data-subagent-preview="">{details.summary}</p>{/if}
              </preview.Content>
            </preview.Root>
          </panel.Row>
        {/each}
      {/snippet}
    </panel.List>
    <panel.Empty>No subagents yet</panel.Empty>
  </panel.Viewport>
</panel.Root>
