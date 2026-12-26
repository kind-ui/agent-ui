<!--
  The track beside the scrollbar that shows each message in `marks`, one `ConversationMark` per 4px step that holds
  one, unless you pass children. Also renders the keyboard-operable shortcuts from `turnMarks`, and with `minimap`
  the whole conversation to scale, `ConversationMinimap`.
-->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Marks> = $props();
</script>

{#snippet steps({ marks, turns }: { marks: readonly number[]; turns: readonly number[] })}
  <parts.Minimap />{#each marks as step (step)}<parts.Mark value={String(step)} />{/each}
  {#if turns.length > 0}<parts.TurnRail>{#each turns as index, i (index)}<parts.TurnMark value={String(index)} ordinal={i + 1} />{/each}</parts.TurnRail>{/if}
{/snippet}

<parts.Marks {...props} children={children ?? steps} />
