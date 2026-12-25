<!--
  One chip: an image's preview, a video's first frame or a file icon, the name, the size, progress or error, Retry and a remove button. Written without
  whitespace between them, which would join the chip's text.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let props: ComponentProps<typeof parts.Item> & { children?: never } = $props();
</script>

<parts.Item {...props}>
  {#snippet children({ item, preview, video, detail })}{#if video}<video
        data-preview=""
        src={`${video}#t=0.1`}
        muted
        playsinline
        preload="metadata"
        aria-hidden="true"
      ></video>{:else if preview}<img
        data-preview=""
        src={preview}
        alt=""
      />{:else}<span data-icon=""></span>{/if}<span data-name="">{item?.name}</span><span data-detail="">{detail}</span
    ><parts.Retry value={props.value} /><parts.Remove value={props.value} />{/snippet}
</parts.Item>
