import type { ReviewThread } from "@kind-ui/agent-ui";

// A thread about a plan, not a line: one comment the person may edit and delete.
export const reviewThread: ReviewThread = {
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
};

/** What the host does with each action: it changes the thread, as a real host would after saving. */
export const reviewThreadHost = (read: () => ReviewThread, write: (next: ReviewThread) => void) => ({
  reply: (body: string) => {
    const thread = read();
    write({
      ...thread,
      comments: [
        ...thread.comments,
        { id: `c${thread.comments.length + 1}`, body, author: { id: "me", name: "You" }, canEdit: true },
      ],
    });
  },
  resolve: (resolved: boolean) => write({ ...read(), resolved }),
  edit: ({ commentId, body }: { commentId: string; body: string }) => {
    const thread = read();
    write({ ...thread, comments: thread.comments.map((c) => (c.id === commentId ? { ...c, body } : c)) });
  },
  remove: (commentId: string) => {
    const thread = read();
    write({ ...thread, comments: thread.comments.filter((c) => c.id !== commentId) });
  },
});
