<!--
  A code block with its language, a wrap toggle and a copy button, or a `diagram` of it, which shows full screen with
  zoom and offers Retry when it fails to draw. Name it with `aria-label`.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import CodeBlockContent from "./CodeBlockContent.svelte";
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

<parts.Root {...props} bind:wrap><parts.Surface
  >{#if header}<parts.Header
    ><parts.Language>{#snippet children({ language })}{language}{/snippet}</parts.Language
    ><parts.Retry>{#snippet children({ label }: { label: string })}{label}{/snippet}</parts.Retry
    ><parts.ZoomOut
    /><parts.ZoomReset
    /><parts.ZoomIn
    /><parts.View
    /><parts.Wrap
    /><parts.Copy nativeButton
    /><parts.FullScreen /></parts.Header
  >{/if}<CodeBlockContent streaming={props.streaming}
  />{#if props.diagram}<parts.Diagram />{/if}</parts.Surface
  ></parts.Root>
