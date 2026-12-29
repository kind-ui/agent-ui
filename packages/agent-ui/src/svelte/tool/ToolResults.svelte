<!-- Gives every Tool inside it a renderer for its result and input kind, beside any renderers around it. -->
<script lang="ts">
  import type { ToolResultEntry } from "@kind-ui/agent-ui/core";
  import type { Snippet } from "svelte";
  import {
    provideToolResultRenderers,
    type ToolInputRenderer,
    type ToolResultRenderer,
    toolResultRenderers,
  } from "./results.js";

  let {
    renderers,
    inputs,
    children,
  }: {
    /** Renderers by result kind: a Tool's `resultKind`, else its call's name. */
    renderers?: Readonly<Record<string, ToolResultEntry<ToolResultRenderer>>>;
    /** Input renderers by the same kind, or `false` to leave that kind's input out. */
    inputs?: Readonly<Record<string, ToolInputRenderer | false>>;
    children?: Snippet;
  } = $props();

  const outer = toolResultRenderers();
  const merged = $derived({
    results: { ...outer().results, ...renderers },
    inputs: { ...outer().inputs, ...inputs },
  });
  provideToolResultRenderers(() => merged);
</script>

{@render children?.()}
