<!--
  Each changed file's path and line counts, with its diff under it when there is one. Tool draws a `"file-change"`
  result this way unless `ToolResults` gives that kind a renderer.
-->
<script lang="ts">
  import { toolFileChanges } from "@kind-ui/agent-ui/core";
  import ToolCodeBlock from "../code-block/ToolCodeBlock.svelte";

  let {
    value,
  }: {
    /** A `ToolFileChange` or a list of them. Anything else renders nothing. */
    value: unknown;
  } = $props();

  const rows = $derived(toolFileChanges(value));
</script>

{#if rows}<ul data-tool-file-changes=""
    >{#each rows as row, index (`${index}:${row.path}`)}<li data-tool-file-change=""
        ><bdi data-tool-file-path="">{row.path}</bdi
        >{#if row.added || row.removed}<span
            data-tool-file-counts=""
            data-added={row.added || undefined}
            data-removed={row.removed || undefined}
          ></span
          >{/if}{#if row.summary}<span data-tool-file-summary="">{row.summary}</span>{/if}{#if row.diff}<ToolCodeBlock
            aria-label={row.diffLabel}
            code={row.diff}
            language="diff"
          />{/if}</li
      >{/each}</ul
  >{/if}
