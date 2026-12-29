<!--
  A tool call as a step: its name and status, then its input, output or error, and its approval. Any `children`
  replace the default parts.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";
  import { inputRenderer, resultEntry, toolResultRenderers } from "./results.js";
  import ToolApproval from "./ToolApproval.svelte";
  import ToolDetail from "./ToolDetail.svelte";
  import ToolError from "./ToolError.svelte";
  import ToolInput from "./ToolInput.svelte";
  import ToolMeta from "./ToolMeta.svelte";
  import ToolOutput from "./ToolOutput.svelte";
  import ToolRetry from "./ToolRetry.svelte";
  import ToolTitle from "./ToolTitle.svelte";
  import ToolTitleLink from "./ToolTitleLink.svelte";

  let { children: content, open = $bindable(), ...props }: ComponentProps<typeof parts.Root> = $props();
  const renderers = toolResultRenderers();
  const kind = $derived(props.resultKind ?? props.call?.name);
  const inputHidden = $derived(
    props.inputHidden ?? inputRenderer(renderers(), kind) === false,
  );
  const outputChrome = $derived(
    props.outputChrome !== false && typeof resultEntry(renderers(), kind) !== "object",
  );
</script>

<parts.Root {...props} {inputHidden} {outputChrome} bind:open
  >{#snippet children(state)}{#if content}{@render content(state)}{:else}<div data-tool-header=""
        ><parts.Trigger><parts.Icon
          /><ToolTitle
          /><ToolDetail
          /><ToolMeta
        /></parts.Trigger><ToolTitleLink
      /></div
      ><parts.Content
        ><ToolInput
        /><ToolOutput
        /><ToolError
        /><ToolRetry
      /></parts.Content
      ><ToolApproval
    />{/if}{/snippet}</parts.Root>
