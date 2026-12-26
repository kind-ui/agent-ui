"use client";

import type { DiffFile, DiffThread } from "@kind-ui/agent-ui";
import type { DiffCommentDraft, DiffResolveTarget } from "@kind-ui/agent-ui/core";
import { useState } from "react";
import { Diff } from "@/components/ui/diff";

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

export default function DiffCommentsExample() {
  const [threads, setThreads] = useState(start);
  // The component keeps nothing: add each comment once it's saved, or reject to keep the draft.
  const comment = async ({ threadId, body, ...anchor }: DiffCommentDraft) => {
    await wait();
    const added = { id: crypto.randomUUID(), author: { id: "you", name: "You" }, body };
    setThreads((all) =>
      threadId
        ? all.map((thread) =>
            thread.id === threadId ? { ...thread, comments: [...thread.comments, added] } : thread,
          )
        : [...all, { id: crypto.randomUUID(), ...anchor, comments: [added] }],
    );
  };
  const resolve = async ({ threadId, resolved }: DiffResolveTarget) => {
    await wait();
    setThreads((all) => all.map((thread) => (thread.id === threadId ? { ...thread, resolved } : thread)));
  };
  return (
    <Diff
      className="w-full max-w-2xl"
      files={files}
      threads={threads}
      onComment={comment}
      onResolve={resolve}
    />
  );
}
