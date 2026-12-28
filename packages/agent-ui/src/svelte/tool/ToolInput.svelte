<!--
  The input as code, labeled "Partial" while it streams, with its copy button, unless you pass children or
  `ToolResults` gives its kind an input renderer. The code block is named by the tool, like "search_docs input".
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import ToolCodeBlock from "../code-block/ToolCodeBlock.svelte";
  import { parts } from "./parts.js";
  import { inputRenderer, toolResultRenderers } from "./results.js";
  import ToolCommand from "./ToolCommand.svelte";
  import ToolCommandToggle from "./ToolCommandToggle.svelte";

  let { children: content, ...props }: ComponentProps<typeof parts.Input> = $props();
  const renderers = toolResultRenderers();
</script>

<parts.Input {...props}
  >{#snippet children(state)}{const render = $derived(state.view && inputRenderer(renderers(), state.view.kind))}{#if content}{@render content(
        state,
      )}{:else if render && state.view}{@render render(state.view)}{:else}<div data-tool-heading=""
        >Input<span data-tool-badge="" data-kind-badge="">Partial</span><parts.InputCopy
      /></div
      >{#if state.hasCommand}<ToolCommand /><ToolCommandToggle />{/if}<ToolCodeBlock
        aria-label={state.label}
        code={state.code}
        language="json"
        streaming={state.streaming}
        highlight={state.highlight}
    />{/if}{/snippet}</parts.Input>
