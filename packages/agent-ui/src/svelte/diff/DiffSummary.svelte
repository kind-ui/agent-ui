<!-- The title, counts, progress and Keep all and Undo all, above several files, unless you pass children. -->
<script lang="ts">
  import type { ComponentProps } from "svelte";
  import DiffKeepAll from "./DiffKeepAll.svelte";
  import DiffSummaryCounts from "./DiffSummaryCounts.svelte";
  import DiffSummaryError from "./DiffSummaryError.svelte";
  import DiffSummaryOutcome from "./DiffSummaryOutcome.svelte";
  import DiffSummaryProgress from "./DiffSummaryProgress.svelte";
  import DiffSummaryTitle from "./DiffSummaryTitle.svelte";
  import DiffTools from "./DiffTools.svelte";
  import DiffUndoAll from "./DiffUndoAll.svelte";
  import DiffUndoAllCancel from "./DiffUndoAllCancel.svelte";
  import DiffUndoAllConfirm from "./DiffUndoAllConfirm.svelte";
  import DiffUndoAllQuestion from "./DiffUndoAllQuestion.svelte";
  import { parts } from "./parts.js";

  let { children, ...props }: ComponentProps<typeof parts.Summary> = $props();
</script>

{#snippet fallback()}<div data-diff-heading=""
    ><DiffSummaryTitle /><DiffSummaryCounts /><DiffSummaryProgress /><DiffSummaryOutcome /></div
  ><parts.SummaryMark /><DiffTools /><parts.SummaryActions
    ><DiffUndoAllQuestion /><DiffUndoAll /><DiffKeepAll /><DiffUndoAllCancel /><DiffUndoAllConfirm
    /></parts.SummaryActions
  ><DiffSummaryError />{/snippet}

<parts.Summary {...props} children={children ?? fallback} />
