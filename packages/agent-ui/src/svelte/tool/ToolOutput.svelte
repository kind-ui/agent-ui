<!--
  The output, once there is one: through the result renderer `ToolResults` gives its kind, else file changes for the
  `"file-change"` kind, else text as markdown and
  any other value as code. Labeled "Preliminary" until it's final, with its copy button, unless you pass children.
  The code block is named by the tool, like "search_docs output".
-->
<script lang="ts">
  import { TOOL_FILE_CHANGE, toolFileChanges } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import ToolCodeBlock from "../code-block/ToolCodeBlock.svelte";
  import { Markdown } from "../markdown/index.js";
  import { parts } from "./parts.js";
  import { resultEntry, toolResultRenderers } from "./results.js";
  import ToolFileChanges from "./ToolFileChanges.svelte";

  let { children: content, ...props }: ComponentProps<typeof parts.Output> = $props();
  const renderers = toolResultRenderers();
</script>

<parts.Output {...props}
  >{#snippet children(state)}{const entry = $derived(resultEntry(renderers(), state.result?.kind))}{const render = $derived(typeof entry === "function" ? entry : entry?.render)}{#if content}{@render content(state)}{:else}{#if state.chrome}<div data-tool-heading=""
        >Output<span data-tool-badge="" data-kind-badge="">Preliminary</span><parts.OutputCopy
      /></div>{/if}{#if state.result && render}{@render render(state.result)}{:else if state.result?.kind === TOOL_FILE_CHANGE && toolFileChanges(
          state.result.value,
        )}<ToolFileChanges value={state.result?.value}
      />{:else if state.kind === "markdown"}<Markdown source={state.text} streaming={state.preliminary} highlight={state.highlight}
      />{:else}<ToolCodeBlock
          aria-label={state.label}
          code={state.text}
          language="json"
          streaming={state.preliminary}
          highlight={state.highlight}
      />{/if}{/if}{/snippet}</parts.Output>
