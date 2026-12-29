<script setup lang="ts">
import type { Thread } from "@kind-ui/agent-ui";
import { ref, shallowRef } from "vue";
import { ThreadList } from "@/components/ui/vue/thread-list";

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
const threads = shallowRef(initialThreads);
const folded = ref(["group:api"]);

function onRowAction(_: string, { threadId }: { threadId: string }) {
  const source = threads.value.find((thread) => thread.id === threadId);
  if (!source) return;
  const id = crypto.randomUUID();
  threads.value = [...threads.value, { ...source, id, title: `${source.title} (copy)`, href: `#${id}` }];
}

const onDelete = (id: string) => {
  threads.value = threads.value.filter((thread) => thread.id !== id);
};
</script>

<template>
  <div style="height: 420px; width: 100%; max-width: 280px">
    <ThreadList
      label="Projects"
      :threads="threads"
      :now="now"
      collapsible-groups
      :collapsed-groups="folded"
      :row-actions="rowActions"
      :on-delete="onDelete"
      @collapsed-groups-change="(groups: string[]) => (folded = groups)"
      @row-action="onRowAction"
    />
  </div>
</template>
