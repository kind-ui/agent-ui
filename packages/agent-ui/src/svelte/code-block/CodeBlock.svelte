<!--
  A code block with its language, a wrap toggle and a copy button, or a `diagram` of it, which shows full screen with
  zoom and offers Retry when it fails to draw. Name it with `aria-label`.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import {
    KindScrollArea,
    KindScrollAreaContent,
    KindScrollAreaScrollbar,
    KindScrollAreaThumb,
    KindScrollAreaViewport,
  } from "../internal/scroll-area/index.js";
  import { parts } from "./parts.js";

  type Props = ComponentProps<typeof parts.Root> & {
    /**
     * Shows the language, the wrap toggle and the copy button.
     * @default true
     */
    header?: boolean;
  };

  let { header = true, wrap = $bindable(), ...props }: Props = $props();
</script>

{#snippet scrollArea()}
  <KindScrollArea stickToEnd={props.streaming ?? false}
    ><KindScrollAreaViewport
      ><KindScrollAreaContent
        ><parts.Code
          >{#snippet children({ lines })}<code
              >{#each lines as line}<span data-line=""
                  >{#each line as token}<span
                      data-font-style={token.fontStyle}
                      style:--kind-code-block-token={token.color}>{token.content}</span
                    >{/each}</span
                >{/each}</code
            >{/snippet}</parts.Code
      ></KindScrollAreaContent
    ></KindScrollAreaViewport
    ><KindScrollAreaScrollbar orientation="horizontal"
      ><KindScrollAreaThumb
    /></KindScrollAreaScrollbar
    ><KindScrollAreaScrollbar orientation="vertical"
      ><KindScrollAreaThumb
    /></KindScrollAreaScrollbar
  ></KindScrollArea>
{/snippet}

<parts.Root {...props} bind:wrap
  >{#if header || props.diagram}<parts.Surface
    >{#if header}<parts.Header
        ><parts.Language>{#snippet children({ language })}{language}{/snippet}</parts.Language
        ><parts.Retry>Retry</parts.Retry
        ><parts.ZoomOut
        /><parts.ZoomReset
        /><parts.ZoomIn
        /><parts.View
        /><parts.Wrap
        /><parts.Copy
        /><parts.FullScreen
      /></parts.Header
    >{/if}{@render scrollArea()}<parts.Diagram
  /></parts.Surface>{:else}{@render scrollArea()}{/if}</parts.Root>
