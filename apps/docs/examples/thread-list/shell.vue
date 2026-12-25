<script setup lang="ts">
import type { Thread } from "@kind-ui/agent-ui";
import { ref, shallowRef } from "vue";
import { ThreadList } from "@/components/ui/vue/thread-list";
import { createToaster, Toaster } from "@/components/ui/vue/toaster";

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

const threads = shallowRef(initialThreads);
const current = ref("launch");

const update = (id: string, change: Partial<Thread>) => {
  threads.value = threads.value.map((thread) => (thread.id === id ? { ...thread, ...change } : thread));
};

const onSelect = (id: string, details: { cancel(): void }) => {
  details.cancel();
  current.value = id;
};
const onReorder = (_id: string, { order }: { order: string[] }) => {
  threads.value = [
    ...order.flatMap((id) => threads.value.filter((thread) => thread.id === id)),
    ...threads.value.filter((thread) => !order.includes(thread.id)),
  ];
};
</script>

<template>
  <div class="flex flex-col items-start gap-3">
    <button
      type="button"
      data-kind-button="secondary"
      @click="update('login', { status: 'awaiting-approval', summary: 'Run `npm publish`?' })"
    >
      Ask for approval in the background
    </button>
    <div :style="{ height: '340px', width: '280px' }">
      <ThreadList
        :threads="threads"
        :value="current"
        :now="now"
        hover-preview
        :toaster="toaster"
        :on-reorder="onReorder"
        :on-archive="(id: string) => update(id, { archived: true })"
        :on-unarchive="(id: string) => update(id, { archived: false })"
        @select="onSelect"
        @pin-change="(id: string, { pinned }: { pinned: boolean }) => update(id, { pinned })"
      />
    </div>
    <Toaster :toaster="toaster" />
  </div>
</template>
