import type { Thread } from "@kind-ui/agent-ui";
import { createSignal } from "solid-js";
import { ThreadList } from "@/components/ui/solid/thread-list";
import { createToaster, Toaster } from "@/components/ui/solid/toaster";

const now = "2026-11-18T12:00:00Z";
const toaster = createToaster();

const initialThreads: Thread[] = (
  [
    {
      id: "release",
      title: "Release checklist for the billing export service",
      updatedAt: "2026-11-18T09:00:00Z",
      pinned: true,
      summary: "3 of 5 steps done",
      preview: "Tag the build once CI is green, then publish the notes and tell support.",
    },
    { id: "design", title: "Design review notes", updatedAt: "2026-11-17T09:00:00Z", pinned: true },
    { id: "incident", title: "Incident follow-up", updatedAt: "2026-11-16T09:00:00Z", pinned: true },
    { id: "login", title: "Fix the login redirect", updatedAt: "2026-11-18T10:30:00Z", status: "running" },
    { id: "launch", title: "Draft the launch post", updatedAt: "2026-11-18T08:00:00Z" },
  ] satisfies Thread[]
).map((thread) => ({ ...thread, href: `#${thread.id}` }));

export default function ThreadListShellExample() {
  const [threads, setThreads] = createSignal(initialThreads);
  const [current, setCurrent] = createSignal("launch");
  const update = (id: string, change: Partial<Thread>) =>
    setThreads((list) => list.map((thread) => (thread.id === id ? { ...thread, ...change } : thread)));

  return (
    <div class="flex flex-col items-start gap-3">
      <button
        type="button"
        data-kind-button="secondary"
        onClick={() => update("login", { status: "awaiting-approval", summary: "Run `npm publish`?" })}
      >
        Ask for approval in the background
      </button>
      <div style={{ height: "340px", width: "280px" }}>
        <ThreadList
          threads={threads()}
          value={current()}
          now={now}
          hoverPreview
          toaster={toaster}
          onSelect={(id, details) => {
            details.cancel();
            setCurrent(id);
          }}
          onPinChange={(id, { pinned }) => update(id, { pinned })}
          onReorder={(_id, { order }) =>
            setThreads((list) => [
              ...order.flatMap((id) => list.filter((thread) => thread.id === id)),
              ...list.filter((thread) => !order.includes(thread.id)),
            ])
          }
          onArchive={(id) => update(id, { archived: true })}
          onUnarchive={(id) => update(id, { archived: false })}
        />
      </div>
      <Toaster toaster={toaster} />
    </div>
  );
}
