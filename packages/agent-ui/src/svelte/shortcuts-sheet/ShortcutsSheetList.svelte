<!-- Every group: its name, then each shortcut's words and keys, unless you pass children. -->
<script lang="ts">
  import type { ShortcutsSheetGroup } from "@kind-ui/agent-ui/core";
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.List> = $props();
</script>

{#snippet groups({ groups }: { groups: ShortcutsSheetGroup[] })}{#each groups as group (group.id)}<div
      data-shortcuts-sheet-group=""
    ><h3 data-shortcuts-sheet-group-label="">{group.label}</h3><ul data-shortcuts-sheet-entries="">{#each group.entries as entry (`${entry.keys} ${entry.description}`)}<li
            data-shortcuts-sheet-entry=""
          ><span>{entry.description}</span><kbd data-kind-kbd="" translate="no">{entry.hint}</kbd></li>{/each}</ul></div>{/each}{/snippet}

<parts.List {...props} children={children ?? groups} />
