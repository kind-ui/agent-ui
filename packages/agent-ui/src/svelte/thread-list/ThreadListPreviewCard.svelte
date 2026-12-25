<!--
  The one UI SDK Hover Card every row's link shares, with `hoverPreview`. Its props are `HoverCardContent`'s, and
  `children` gets the thread's id in place of a `ThreadListPreview`.
-->
<script lang="ts">
  import type { ThreadListPreviewCardState } from "@kind-ui/agent-ui/core";
  import { HoverCardContent } from "@ui-sdk/svelte/hover-card";
  import type { ComponentProps, Snippet } from "svelte";
  import { parts } from "./parts.js";
  import ThreadListPreview from "./ThreadListPreview.svelte";

  type ContentProps = ComponentProps<typeof HoverCardContent>;
  type Props = { [K in keyof ContentProps as K extends "children" ? never : K]: ContentProps[K] } & {
    children?: Snippet<[string]>;
  };

  let { children: content, ...props }: Props = $props();
</script>

<parts.PreviewCard>
  {#snippet children(state: ThreadListPreviewCardState)}
    <HoverCardContent
      anchor={state.anchor}
      side="right"
      align="start"
      sideOffset={8}
      data-kind-popup=""
      {...props}
    >
      {#snippet children(card: { payload?: unknown })}{#if typeof card.payload === "string"}{#if content}{@render content(
              card.payload,
            )}{:else}<ThreadListPreview value={card.payload} />{/if}{/if}{/snippet}
    </HoverCardContent>
  {/snippet}
</parts.PreviewCard>
