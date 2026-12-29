<script module lang="ts">
  export const variants = ["all", "resolved"];
</script>

<script lang="ts">
  import type { ReviewThread as ReviewThreadData } from "@kind-ui/agent-ui";
  import { ReviewThread } from "../../../../src/svelte/review-thread/index.js";
  import { reviewThread, reviewThreadHost } from "../../shared/review-thread.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  // svelte-ignore state_referenced_locally
  let thread = $state.raw<ReviewThreadData>({ ...reviewThread, resolved: variant === "resolved" });
  const host = reviewThreadHost(
    () => thread,
    (next) => (thread = next),
  );
</script>

<div class="w-[30rem] p-6">
  <ReviewThread
    id="thread"
    {thread}
    onReply={host.reply}
    onResolve={host.resolve}
    onEditComment={host.edit}
    onDeleteComment={host.remove}
  />
</div>
