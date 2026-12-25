<!--
  A Diff of every file that renders only the selected one, under its summary, unless you pass children. Keep all and
  Undo all act on every file, shown or not.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { Diff, DiffFile, DiffList, DiffSummary } from "../diff/index.js";
  import { parts } from "./parts.js";

  let { children: content, ...props }: ComponentProps<typeof parts.Diff> = $props();

  // The review owns which files are open.
  const keep = () => {};
</script>

<parts.Diff {...props}
  >{#snippet children(diff)}{#if content}{@render content(diff)}{:else}<Diff
        files={diff.files}
        label={diff.label}
        bind:open={() => diff.open, keep}
        onOpenChange={diff.onOpenChange}
        onKeep={diff.onKeep}
        onUndo={diff.onUndo}
        perChange={diff.perChange}
        bind:view={() => diff.view, keep}
        onViewChange={diff.onViewChange}
        highlight={diff.highlight}
        keepLabel={diff.keepLabel}
        undoLabel={diff.undoLabel}
        agentConfirm={diff.agentConfirm}
        motion={diff.motion}
        ><DiffSummary />{#if diff.current !== null}{#key diff.current}<parts.File value={diff.current}
              ><DiffList
                >{#snippet children()}<DiffFile value={diff.current as string} />{/snippet}</DiffList
              ></parts.File
            >{/key}{/if}</Diff
      >{/if}{/snippet}</parts.Diff
>
