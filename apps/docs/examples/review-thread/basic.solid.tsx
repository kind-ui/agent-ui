import type { ReviewThread as Thread } from "@kind-ui/agent-ui";
import { createSignal } from "solid-js";
import { ReviewThread } from "@/components/ui/solid/review-thread";

export default function ReviewThreadExample() {
  const [thread, setThread] = createSignal<Thread>({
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

  return (
    <div class="w-full max-w-xl">
      <ReviewThread
        thread={thread()}
        onReply={(body) =>
          setThread((t) => ({
            ...t,
            comments: [...t.comments, { id: crypto.randomUUID(), body, author: { id: "me", name: "You" } }],
          }))
        }
        onResolve={(resolved) => setThread((t) => ({ ...t, resolved }))}
        onEditComment={({ commentId, body }) =>
          setThread((t) => ({
            ...t,
            comments: t.comments.map((c) => (c.id === commentId ? { ...c, body } : c)),
          }))
        }
        onDeleteComment={(commentId) =>
          setThread((t) => ({ ...t, comments: t.comments.filter((c) => c.id !== commentId) }))
        }
      />
    </div>
  );
}
