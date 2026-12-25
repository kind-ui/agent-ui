<script lang="ts">
  import {
    KindScrollArea,
    KindScrollAreaContent,
    KindScrollAreaScrollbar,
    KindScrollAreaThumb,
    KindScrollAreaViewport,
  } from "../internal/scroll-area/index.js";
  import { parts } from "./parts.js";

  let { streaming }: { streaming?: boolean } = $props();
</script>

<KindScrollArea stickToEnd={streaming ?? false}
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
