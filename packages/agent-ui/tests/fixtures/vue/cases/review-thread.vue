<script lang="ts">
export const variants = ["all", "resolved"] as const;
</script>

<script setup lang="ts">
import type { ReviewThread as ThreadData } from "@kind-ui/agent-ui";
import { shallowRef } from "vue";
import { ReviewThread } from "../../../../src/vue/review-thread.js";
import { reviewThread, reviewThreadHost } from "../../shared/review-thread.js";

const props = defineProps<{ variant: string; params: URLSearchParams }>();

const thread = shallowRef<ThreadData>({ ...reviewThread, resolved: props.variant === "resolved" });
const host = reviewThreadHost(
  () => thread.value,
  (next) => {
    thread.value = next;
  },
);
</script>

<template>
  <div class="w-[30rem] p-6">
    <ReviewThread
      id="thread"
      :thread="thread"
      :on-reply="host.reply"
      :on-resolve="host.resolve"
      :on-edit-comment="host.edit"
      :on-delete-comment="host.remove"
    />
  </div>
</template>
