import type { Thread } from "@kind-ui/agent-ui";
import { createSignal } from "solid-js";
import { ThreadList } from "@/components/ui/solid/thread-list";

const now = "2026-11-18T12:00:00Z";

const initialThreads: Thread[] = (
  [
    { id: "login", title: "Fix the login redirect", group: "web", meta: ["fix/login"], status: "running" },
    { id: "search", title: "Speed up the search query", group: "web", meta: ["perf"] },
    { id: "theme", title: "Add dark mode to settings", group: "web" },
    { id: "push", title: "Retry failed push notifications", group: "mobile", meta: ["ios", "android"] },
    { id: "onboarding", title: "Shorten onboarding", group: "mobile" },
    { id: "schema", title: "Migrate the user schema", group: "api", meta: ["db"] },
    { id: "limits", title: "Rate limit the export endpoint", group: "api" },
  ] satisfies Thread[]
).map((thread) => ({ ...thread, href: `#${thread.id}`, updatedAt: now }));

const rowActions = [{ id: "duplicate", label: "Duplicate" }];

export default function ThreadListProjectsExample() {
  const [threads, setThreads] = createSignal(initialThreads);
  const [folded, setFolded] = createSignal(["group:api"]);

  return (
    <div style={{ height: "420px", width: "100%", "max-width": "280px" }}>
      <ThreadList
        label="Projects"
        threads={threads()}
        now={now}
        collapsibleGroups
        collapsedGroups={folded()}
        onCollapsedGroupsChange={(groups) => setFolded(groups)}
        rowActions={rowActions}
        onRowAction={(_, { threadId }) => {
          const source = threads().find((thread) => thread.id === threadId);
          if (!source) return;
          const id = crypto.randomUUID();
          setThreads((list) => [...list, { ...source, id, title: `${source.title} (copy)`, href: `#${id}` }]);
        }}
        onDelete={(id) => setThreads((list) => list.filter((thread) => thread.id !== id))}
      />
    </div>
  );
}
