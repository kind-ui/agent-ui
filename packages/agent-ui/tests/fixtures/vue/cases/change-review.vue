<script lang="ts">
export const variants = ["all", "static", "refused", "budget"] as const;

// The Diff asks a person to confirm an agent's actions while Undo is offered; the spec plays that person.
export const allow = () => true;
</script>

<script setup lang="ts">
import type { DiffFile } from "@kind-ui/agent-ui";
import type { ChangeReviewOptions } from "@kind-ui/agent-ui/core";
import { onMounted, shallowRef } from "vue";
import { ChangeReview } from "../../../../src/vue/change-review.js";
import { type ChangeReviewLog, manyFiles, review } from "../../shared/change-review.js";
import { createDiffHost } from "../../shared/diff.js";
import { expose } from "../../shared/expose.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const log: ChangeReviewLog = { selected: [] };

const actions = props.variant !== "static";
const refuse = props.variant === "refused";

const list = shallowRef<DiffFile[]>(
  props.variant === "budget" ? manyFiles(Number(props.params.get("files") ?? 5)) : review,
);
const host = createDiffHost(
  () => list.value,
  (next) => {
    list.value = next;
  },
);

function selectedChange(...[path, details]: Parameters<NonNullable<ChangeReviewOptions["onSelectedChange"]>>) {
  log.selected.push(`${path} ${details.reason}`);
  if (refuse) details.cancel();
}

onMounted(() => expose({ kindDiff: host.handle, kindLog: log }));
</script>

<template>
  <div v-if="['all', 'static', 'refused', 'budget'].includes(props.variant)" class="flex w-[64rem] max-w-full flex-col gap-4 p-6">
    <button type="button">Before</button>
    <ChangeReview
      id="review"
      :files="list"
      :on-keep="actions ? host.onKeep : undefined"
      :on-undo="actions ? host.onUndo : undefined"
      @selected-change="selectedChange"
    />
    <button type="button">After</button>
  </div>
  <p v-else data-no-case>No case</p>
</template>
