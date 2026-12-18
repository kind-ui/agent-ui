<!-- The changed files as a File Tree, unless you pass children. Pressing a file, or Enter on it, selects it. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { FileTree } from "../file-tree/index.js";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.List> = $props();

  // The review owns the selection and the open folders.
  const keep = () => {};
</script>

<parts.List {...props}
  >{#snippet children(tree)}{#if content}{@render content(tree)}{:else}<FileTree
        entries={tree.entries}
        bind:value={() => tree.value, keep}
        bind:expanded={() => tree.expanded, keep}
        label={tree.label}
        onValueChange={tree.onValueChange}
        onExpandedChange={tree.onExpandedChange}
        motion={tree.motion}
    />{/if}{/snippet}</parts.List
>
