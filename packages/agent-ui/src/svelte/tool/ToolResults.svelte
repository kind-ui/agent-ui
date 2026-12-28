<!-- Gives every Tool inside it a renderer for its result kind, beside any renderers around it. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { provideToolResultRenderers, type ToolResultRenderer, toolResultRenderers } from "./results.js";

  let {
    renderers,
    children,
  }: {
    /** Renderers by result kind: a Tool's `resultKind`, else its call's name. */
    renderers: Readonly<Record<string, ToolResultRenderer>>;
    children?: Snippet;
  } = $props();

  const outer = toolResultRenderers();
  const merged = $derived({ ...outer(), ...renderers });
  provideToolResultRenderers(() => merged);
</script>

{@render children?.()}
