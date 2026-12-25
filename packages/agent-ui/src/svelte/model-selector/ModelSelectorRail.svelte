<!-- UI SDK Segmented Control over every model, the pinned ones and each provider. Rendered only with `providerRail`. -->
<script lang="ts">
  import type { ModelSelectorRailState } from "@kind-ui/agent-ui/core";
  import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/svelte/segmented-control";
  import type { ComponentProps, Snippet } from "svelte";
  import { parts } from "./parts.js";

  type Props = ComponentProps<typeof parts.Rail>;

  let { children: content, ...props }: Props = $props();
  // The control stays uncontrolled: the primitive writes its value through the controller.
  const unbound = () => undefined;
  const keep = () => {};
</script>

<parts.Rail {...props}>
  {#snippet children(state: ModelSelectorRailState)}
    {#if content}{@render (content as Snippet<[ModelSelectorRailState]>)(state)}{:else}
      <SegmentedControl
        controller={state.controller}
        defaultValue={state.defaultValue}
        bind:value={unbound, keep}
        orientation={state.orientation}
        disabled={state.disabled}
        aria-label={state["aria-label"]}
        data-agent-hidden=""
      >
        {#each state.items as item (item.value)}
          <SegmentedControlItem value={item.value} title={item.label} data-picker-tab={item.kind}
            ><span data-picker-tab-icon="" aria-hidden="true"
              >{#if item.kind === "group"}{#if typeof item.icon === "string"}<img src={item.icon} alt="" />{:else if item.icon}{@render (item.icon as Snippet)()}{:else}{item.initial}{/if}{/if}</span
            ><span data-picker-meta-label="">{item.label}</span></SegmentedControlItem
          >
        {/each}
      </SegmentedControl>
    {/if}
  {/snippet}
</parts.Rail>
