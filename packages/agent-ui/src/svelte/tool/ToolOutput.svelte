<!--
  The output, once there is one: through the result renderer `ToolResults` gives its kind, else file changes for the
  `"file-change"` kind, else text as markdown and any other value as code.
-->
<script lang="ts">
  import { TOOL_FILE_CHANGE, toolFileChanges, type Highlight, type ToolResult } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import ToolCodeBlock from "../code-block/ToolCodeBlock.svelte";
  import { Markdown } from "../markdown/index.js";
  import { parts } from "./parts.js";
  import {
    resolveResultRenderer,
    toolResultRenderers,
    type ResolvedToolResultRenderer,
  } from "./results.js";
  import ToolFileChanges from "./ToolFileChanges.svelte";

  type OutputState = {
    label: string;
    kind: "markdown" | "code";
    text: string;
    preliminary: boolean;
    highlight: Highlight | undefined;
    result: ToolResult | undefined;
  };

  let { children: content, ...props }: ComponentProps<typeof parts.Output> = $props();
  const renderers = toolResultRenderers();
  const renderer = (result: ToolResult | undefined): ResolvedToolResultRenderer | undefined => {
    const entry = result && Object.hasOwn(renderers().results, result.kind)
      ? renderers().results[result.kind]
      : undefined;
    return entry && resolveResultRenderer(entry);
  };
</script>

{#snippet renderedOutput(state: OutputState, resultRenderer: ResolvedToolResultRenderer | undefined)}
  {#if resultRenderer?.chrome !== false}
    <div data-tool-heading="">
      Output<span data-tool-badge="" data-kind-badge="">Preliminary</span><parts.OutputCopy />
    </div>
  {/if}
  {#if state.result && resultRenderer}
    {@render resultRenderer.render(state.result)}
  {:else if state.result?.kind === TOOL_FILE_CHANGE && toolFileChanges(state.result.value)}
    <ToolFileChanges value={state.result.value} />
  {:else if state.kind === "markdown"}
    <Markdown source={state.text} streaming={state.preliminary} highlight={state.highlight} />
  {:else}
    <ToolCodeBlock
      aria-label={state.label}
      code={state.text}
      language="json"
      streaming={state.preliminary}
      highlight={state.highlight}
    />
  {/if}
{/snippet}

<parts.Output {...props}>
  {#snippet children(state)}
    {#if content}
      {@render content(state)}
    {:else}
      {@render renderedOutput(state, renderer(state.result))}
    {/if}
  {/snippet}
</parts.Output>
