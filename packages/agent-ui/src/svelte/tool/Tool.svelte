<!--
  A tool call as a step: its name and status, then its input, output or error, and its approval. Any `children`
  replace the default parts.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import { inputRenderer, toolResultRenderers } from "./results.js";
  import ToolApproval from "./ToolApproval.svelte";
  import ToolDetail from "./ToolDetail.svelte";
  import ToolError from "./ToolError.svelte";
  import ToolInput from "./ToolInput.svelte";
  import ToolMeta from "./ToolMeta.svelte";
  import ToolOutput from "./ToolOutput.svelte";
  import ToolRetry from "./ToolRetry.svelte";
  import ToolTitle from "./ToolTitle.svelte";

  let { children: content, open = $bindable(), ...props }: ComponentProps<typeof parts.Root> = $props();
  const renderers = toolResultRenderers();
  const inputHidden = $derived(
    props.inputHidden ?? inputRenderer(renderers(), props.resultKind ?? props.call?.name) === false,
  );
</script>

<parts.Root {...props} {inputHidden} bind:open
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}<div data-tool-header=""
        ><parts.Trigger
        ><parts.Icon
        /><span data-tool-title-group=""
          ><ToolTitle
          /><ToolDetail
        /></span><ToolMeta
      /></parts.Trigger
      ><parts.TitleLink
      /></div
      ><parts.Content
        ><ToolInput
        /><ToolOutput
        /><ToolError
        /><ToolRetry
      /></parts.Content
      ><ToolApproval
    />{/if}{/snippet}</parts.Root>
