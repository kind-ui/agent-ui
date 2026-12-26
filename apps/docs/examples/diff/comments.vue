<script setup lang="ts">
import type { DiffFile, DiffThread } from "@kind-ui/agent-ui";
import type { DiffCommentDraft, DiffResolveTarget } from "@kind-ui/agent-ui/core";
import { shallowRef } from "vue";
import { Diff } from "@/components/ui/vue/diff";

const files: DiffFile[] = [
  {
    path: "src/lib/auth/sign-in.ts",
    before: `export async function signIn(email: string, password: string) {
  const user = await db.users.find({ email });
  if (!user) throw new Error("Not found");
  const ok = compare(password, user.hash);
  return { ok, user };
}
`,
    after: `export async function signIn(email: string, password: string) {
  const user = await db.users.find({ email });
  if (!user) return { ok: false, reason: "unknown-user" };
  const ok = await compare(password, user.hash);
  return { ok, user };
}
`,
  },
];

const start: DiffThread[] = [
  {
    id: "t1",
    path: "src/lib/auth/sign-in.ts",
    side: "new",
    line: 3,
    comments: [
      {
        id: "c1",
        author: { id: "ada", name: "Ada" },
        body: "Callers still catch this. Can we keep the throw until they're updated?",
      },
    ],
  },
];

const wait = () => new Promise((resolve) => setTimeout(resolve, 600));

const threads = shallowRef(start);

// The component keeps nothing: add each comment once it's saved, or reject to keep the draft.
const comment = async ({ threadId, body, ...anchor }: DiffCommentDraft) => {
  await wait();
  const added = { id: crypto.randomUUID(), author: { id: "you", name: "You" }, body };
  threads.value = threadId
    ? threads.value.map((thread) =>
        thread.id === threadId ? { ...thread, comments: [...thread.comments, added] } : thread,
      )
    : [...threads.value, { id: crypto.randomUUID(), ...anchor, comments: [added] }];
};
const resolve = async ({ threadId, resolved }: DiffResolveTarget) => {
  await wait();
  threads.value = threads.value.map((thread) => (thread.id === threadId ? { ...thread, resolved } : thread));
};
</script>

<template>
  <Diff class="w-full max-w-2xl" :files="files" :threads="threads" :on-comment="comment" :on-resolve="resolve" />
</template>
