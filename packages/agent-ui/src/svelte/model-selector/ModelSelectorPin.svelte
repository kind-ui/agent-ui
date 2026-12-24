<!-- A row's pin, for pointers; Mod+D pins the highlighted model from the keyboard. -->
<script lang="ts">
  import type { ModelSelectorPinState } from "@kind-ui/agent-ui/core";
  import type { ComponentProps, Snippet } from "svelte";
  import { parts } from "./parts.js";

  type Props = ComponentProps<typeof parts.Pin>;

  let { children: content, ...props }: Props = $props();
</script>

<parts.Pin {...props}>
  {#snippet children(state: ModelSelectorPinState)}
    {#if content}{@render (content as Snippet<[ModelSelectorPinState]>)(state)}{:else}<span
        data-picker-pin-mark=""
        aria-hidden="true"
        title={state.title}
      ></span>{#if state.pinned}<span data-picker-meta-label="">, {state.pinnedLabel}</span>{/if}{/if}
  {/snippet}
</parts.Pin>
