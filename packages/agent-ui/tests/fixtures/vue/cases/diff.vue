<script lang="ts">
export const variants = [
  "all",
  "live",
  "single",
  "no-line-numbers",
  "stream",
  "budget",
  "view",
  "split",
  "long",
  "comments",
  "large",
] as const;
</script>

<script setup lang="ts">
import type { DiffFile, DiffThread } from "@kind-ui/agent-ui";
import type { DiffView } from "@kind-ui/agent-ui/core";
import { computed, onMounted, shallowRef } from "vue";
import { Diff } from "../../../../src/vue/diff.js";
import {
  bigPatch,
  commentThreads,
  createCommentHost,
  createDiffHost,
  createHighlighter,
  files,
  frames,
  largeFile,
  run,
  streamedSession,
  viewCases,
  viewFile,
  viewOf,
} from "../../shared/diff.js";
import { expose } from "../../shared/expose.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const noop = () => new Promise<void>(() => {});

const live: Record<string, { initial: DiffFile[]; open?: string[] }> = {
  live: { initial: run, open: [files.signIn.path] },
  single: { initial: [files.packageJson] },
  "no-line-numbers": { initial: [files.edited] },
  stream: { initial: [files.signIn, streamedSession(4)], open: [files.session.path] },
};

const setup = live[props.variant];
const list = shallowRef<DiffFile[]>(setup?.initial ?? []);
const host = createDiffHost(
  () => list.value,
  (next) => {
    list.value = next;
  },
);

const threads = shallowRef<DiffThread[]>(commentThreads);
const comments = createCommentHost(
  () => threads.value,
  (next) => {
    threads.value = next;
  },
);
const large = props.variant === "large" ? largeFile(Number(props.params.get("lines") ?? 5000)) : undefined;

const count = Number(props.params.get("lines") ?? 10);
const extra = shallowRef(0);
const big = computed(() => bigPatch(count, extra.value));

const viewParams = props.variant === "view" ? props.params : viewCases[props.variant];
const viewed = viewParams && viewFile(viewParams);
const { requests, highlight } = createHighlighter();
const views: DiffView[] = [];

onMounted(() => {
  if (viewed) expose({ kindDiffView: { requests, views } });
  if (setup) expose({ kindDiff: host.handle });
  if (props.variant === "comments") expose({ kindDiffComments: comments.handle });
  if (props.variant === "budget")
    expose({
      kindDiffStream: () => {
        extra.value += 1;
      },
    });
});
</script>

<template>
  <div v-if="props.variant === 'all'" class="flex w-[48rem] max-w-full flex-col gap-6 p-6">
    <Diff
      v-for="frame in frames"
      :id="frame.id"
      :key="frame.id"
      :files="frame.files"
      :default-open="frame.open"
      :on-keep="noop"
      :on-undo="noop"
    />
  </div>
  <div v-else-if="setup" class="flex w-[48rem] max-w-full flex-col gap-4 p-6">
    <button type="button">Before</button>
    <Diff
      id="live"
      :files="list"
      :default-open="setup.open"
      :on-keep="host.onKeep"
      :on-undo="host.onUndo"
      @open-change="host.onOpenChange"
    />
    <button type="button">After</button>
  </div>
  <div v-else-if="props.variant === 'budget'" class="w-[48rem] p-6">
    <Diff id="budget" :files="[big]" />
  </div>
  <div v-else-if="viewed && viewParams" class="w-[56rem] max-w-full p-6">
    <Diff
      id="view"
      :files="viewParams?.has('several') ? [viewed, files.signIn] : [viewed]"
      :default-open="[viewed.path]"
      :default-view="viewOf(viewParams)"
      :on-keep="viewParams?.has('review') ? noop : undefined"
      :highlight="highlight"
      @view-change="(view) => views.push(view)"
    />
  </div>
  <div v-else-if="props.variant === 'comments'" class="flex w-[48rem] max-w-full flex-col gap-4 p-6">
    <Diff
      id="comments"
      :files="[files.signIn]"
      :threads="threads"
      :on-comment="comments.onComment"
      :on-resolve="comments.onResolve"
    />
  </div>
  <div v-else-if="large" class="w-[48rem] p-6">
    <Diff
      id="large"
      :files="[large]"
      :default-open="[large.path]"
      :on-comment="props.params.has('comment') ? noop : undefined"
    />
  </div>
  <p v-else data-no-case>No case</p>
</template>
