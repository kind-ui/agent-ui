<script lang="ts">
  import type { Thread } from "@kind-ui/agent-ui";
  import { ThreadList } from "@/components/ui/svelte/thread-list/index.js";
  import { createToaster, Toaster } from "@/components/ui/svelte/toaster/index.js";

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
  let threads = $state.raw(initialThreads);
  let current = $state("launch");

  const update = (id: string, change: Partial<Thread>) => {
    threads = threads.map((thread) => (thread.id === id ? { ...thread, ...change } : thread));
  };
</script>

<div class="flex flex-col items-start gap-3">
  <button
    type="button"
    data-kind-button="secondary"
    onclick={() => update("login", { status: "awaiting-approval", summary: "Run `npm publish`?" })}
  >
    Ask for approval in the background
  </button>
  <div style="height: 340px; width: 280px">
    <ThreadList
      {threads}
      value={current}
      {now}
      hoverPreview
      {toaster}
      onSelect={(id: string, details: { cancel(): void }) => {
        details.cancel();
        current = id;
      }}
      onPinChange={(id: string, { pinned }: { pinned: boolean }) => update(id, { pinned })}
      onReorder={(_id: string, { order }: { order: string[] }) => {
        threads = [
          ...order.flatMap((id) => threads.filter((thread) => thread.id === id)),
          ...threads.filter((thread) => !order.includes(thread.id)),
        ];
      }}
      onArchive={(id: string) => update(id, { archived: true })}
      onUnarchive={(id: string) => update(id, { archived: false })}
    />
  </div>
  <Toaster {toaster} />
</div>
