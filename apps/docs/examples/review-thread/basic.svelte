<script lang="ts">
  import type { ReviewThread as Thread } from "@kind-ui/agent-ui";
  import { ReviewThread } from "@/components/ui/svelte/review-thread/index.js";

  let thread = $state.raw<Thread>({
    id: "plan",
    title: "Migration plan",
    comments: [
      { id: "c1", body: "Should step 2 run **before** the backfill?", author: { id: "ada", name: "Ada" } },
      {
        id: "c2",
        body: "Yes, it adds the column the backfill writes.",
        author: { id: "me", name: "You" },
        canEdit: true,
        canDelete: true,
      },
    ],
  });
</script>

<div class="w-full max-w-xl">
  <ReviewThread
    {thread}
    onReply={(body: string) =>
      (thread = {
        ...thread,
        comments: [...thread.comments, { id: crypto.randomUUID(), body, author: { id: "me", name: "You" } }],
      })}
    onResolve={(resolved: boolean) => (thread = { ...thread, resolved })}
    onEditComment={({ commentId, body }: { commentId: string; body: string }) =>
      (thread = { ...thread, comments: thread.comments.map((c) => (c.id === commentId ? { ...c, body } : c)) })}
    onDeleteComment={(commentId: string) =>
      (thread = { ...thread, comments: thread.comments.filter((c) => c.id !== commentId) })}
  />
</div>
