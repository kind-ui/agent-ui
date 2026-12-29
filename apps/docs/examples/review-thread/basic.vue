<script setup lang="ts">
import type { ReviewThread as Thread } from "@kind-ui/agent-ui";
import { shallowRef } from "vue";
import { ReviewThread } from "@/components/ui/vue/review-thread";

const thread = shallowRef<Thread>({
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
});

const reply = (body: string) => {
  thread.value = {
    ...thread.value,
    comments: [
      ...thread.value.comments,
      { id: crypto.randomUUID(), body, author: { id: "me", name: "You" } },
    ],
  };
};
const resolve = (resolved: boolean) => {
  thread.value = { ...thread.value, resolved };
};
const edit = ({ commentId, body }: { commentId: string; body: string }) => {
  thread.value = {
    ...thread.value,
    comments: thread.value.comments.map((c) => (c.id === commentId ? { ...c, body } : c)),
  };
};
const remove = (commentId: string) => {
  thread.value = { ...thread.value, comments: thread.value.comments.filter((c) => c.id !== commentId) };
};
</script>

<template>
  <div class="w-full max-w-xl">
    <ReviewThread
      :thread="thread"
      :on-reply="reply"
      :on-resolve="resolve"
      :on-edit-comment="edit"
      :on-delete-comment="remove"
    />
  </div>
</template>
