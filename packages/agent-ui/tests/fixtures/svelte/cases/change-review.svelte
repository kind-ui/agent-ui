<script module lang="ts">
  export const variants = ["all", "static", "refused", "budget"];

  // The Diff asks a person to confirm an agent's actions while Undo is offered; the spec plays that person.
  export const allow = () => true;
</script>

<script lang="ts">
  import type { DiffFile } from "@kind-ui/agent-ui";
  import { ChangeReview } from "../../../../src/svelte/change-review/index.js";
  import { type ChangeReviewLog, manyFiles, review } from "../../shared/change-review.js";
  import { createDiffHost } from "../../shared/diff.js";
  import { expose } from "../../shared/expose.js";

  let { variant, params }: { variant: string; params: URLSearchParams } = $props();

  const log: ChangeReviewLog = { selected: [] };

  const initial = () => (variant === "budget" ? manyFiles(Number(params.get("files") ?? 5)) : review);
  let list: DiffFile[] = $state.raw(initial());
  const host = createDiffHost(
    () => list,
    (next) => (list = next),
  );
  const actions = $derived(variant !== "static");
  const refuse = $derived(variant === "refused");

  expose({ kindDiff: host.handle, kindLog: log });
</script>

<div class="flex w-[64rem] max-w-full flex-col gap-4 p-6">
  <button type="button">Before</button>
  <ChangeReview
    id="review"
    files={list}
    onSelectedChange={(path, details) => {
      log.selected.push(`${path} ${details.reason}`);
      if (refuse) details.cancel();
    }}
    onKeep={actions ? host.onKeep : undefined}
    onUndo={actions ? host.onUndo : undefined}
  />
  <button type="button">After</button>
</div>
