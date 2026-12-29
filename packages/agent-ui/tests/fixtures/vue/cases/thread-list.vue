<script lang="ts">
import type { AgentAction } from "@ui-sdk/vue/agent";
import { threadListHost } from "../../shared/thread-list.js";

export const variants = [
  "all",
  "custom",
  "no-confirm",
  "ten",
  "thousand",
  "inbox",
  "nothing-waiting",
  "archived",
  "pinned",
  "background",
] as const;

const handlers = threadListHost();

export const allow = (step: AgentAction) => !step.confirm || handlers.host.permit;
</script>

<script setup lang="ts">
import type { Thread } from "@kind-ui/agent-ui";
import { onMounted, shallowRef } from "vue";
import { ThreadList } from "../../../../src/vue/thread-list.js";
import { createToaster, Toaster } from "../../../../src/vue/toaster.js";
import { expose } from "../../shared/expose.js";
import {
  archivedThreads,
  customRowActions,
  doneThreads,
  threads as fixed,
  INBOX_NOW,
  inboxThreads,
  manyThreads,
  NOW,
  pinnedThreads,
  reordered,
} from "../../shared/thread-list.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const { host, select, newThread, rename, pin, share, rowAction, remove, loadMore, archive, move } = handlers;

const sets: Record<string, () => Thread[]> = {
  ten: () => manyThreads(10),
  thousand: () => manyThreads(1000),
  inbox: () => inboxThreads,
  "nothing-waiting": () => doneThreads,
  archived: () => archivedThreads,
};
const shell = props.variant === "pinned" || props.variant === "background";
const queue = createToaster();
const initial = shell ? pinnedThreads : (sets[props.variant]?.() ?? fixed);
const inbox = ["inbox", "nothing-waiting", "archived"].includes(props.variant);
const view = props.variant === "archived" ? "archived" : undefined;
const confirmDelete = props.variant === "no-confirm" ? false : undefined;

const threads = shallowRef(initial);
const value = shallowRef<string | null>(shell ? "t3" : inbox ? null : (initial[1]?.id ?? null));
const loadStatus = shallowRef<"idle" | "loading" | "error">();

type Update<T> = T | ((previous: T) => T);
const apply = <T,>(previous: T, next: Update<T>) =>
  typeof next === "function" ? (next as (previous: T) => T)(previous) : next;

const change = (id: string, values: Partial<Thread>) => {
  threads.value = threads.value.map((each) => (each.id === id ? { ...each, ...values } : each));
};
function onShellSelect(id: string, details: { reason: string; source?: string; cancel(): void }) {
  select(id, details);
  value.value = id;
  details.cancel();
}
function onReorder(id: string, details: Parameters<typeof move>[1] & { order: string[] }) {
  move(id, details);
  threads.value = reordered(threads.value, details.order);
}
const onShellArchive = (id: string, details: { source: string }) =>
  archive(id, details).then(() => change(id, { archived: true }));

onMounted(() =>
  expose({
    kindHost: host,
    kindThreadList: {
      setThreads: (next: Update<Thread[]>) => {
        threads.value = apply(threads.value, next);
      },
      setValue: (next: Update<string | null>) => {
        value.value = apply(value.value, next);
      },
      setStatus: (next: Update<"idle" | "loading" | "error" | undefined>) => {
        loadStatus.value = apply(loadStatus.value, next);
      },
      manyThreads,
    },
  }),
);
</script>

<template>
  <div v-if="shell" class="flex h-[600px] w-[340px] flex-col p-2">
    <ThreadList
      id="threads"
      :threads="threads"
      :value="value"
      :now="NOW"
      time-zone="UTC"
      hover-preview
      :on-rename="rename"
      :toaster="variant === 'pinned' ? queue : undefined"
      :on-archive="onShellArchive"
      :on-unarchive="(id: string) => change(id, { archived: false })"
      :on-reorder="onReorder"
      @select="onShellSelect"
      @pin-change="(id: string, { pinned }: { pinned: boolean }) => change(id, { pinned })"
    />
    <Toaster v-if="variant === 'pinned'" :toaster="queue" />
  </div>
  <div v-else class="flex h-[600px] w-[400px] flex-col p-2">
    <ThreadList
      id="threads"
      :threads="threads"
      :value="value"
      :now="inbox ? INBOX_NOW : NOW"
      time-zone="UTC"
      :group-by="inbox ? 'status' : undefined"
      :view="view"
      :on-archive="inbox ? archive : undefined"
      :on-unarchive="inbox ? archive : undefined"
      :confirm-delete="confirmDelete"
      :has-more="initial.length > 100"
      :status="loadStatus"
      :on-rename="rename"
      :on-delete="remove"
      :row-actions="variant === 'custom' ? customRowActions : undefined"
      :on-row-action="variant === 'custom' ? rowAction : undefined"
      @select="select"
      @new="newThread"
      @pin-change="pin"
      @share="share"
      @load-more="loadMore"
    />
  </div>
</template>
