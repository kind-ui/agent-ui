import type { DiffDecision, DiffFile, DiffThread } from "@kind-ui/agent-ui";
import type {
  DiffActionDetails,
  DiffCommentDetails,
  DiffCommentDraft,
  DiffResolveTarget,
  DiffTarget,
  DiffView,
  Highlight,
} from "@kind-ui/agent-ui/core";

const lines = (count: number, line: (i: number) => string) =>
  `${Array.from({ length: count }, (_, i) => line(i + 1)).join("\n")}\n`;

const signInBefore = `import { db } from "../db";
import { compare } from "./hash";
import type { Result } from "./types";

// Signs a person in with their email and password.
//
// Returns why it failed, so the form can say so.
//
// The session is created only once the password matches.
//
// Rate limits live in the route, not here.
//
// Keep this file free of framework imports.
//
//
//
//
//
export async function signIn(email: string, password: string) {
  const user = await db.users.find({ email });
  if (!user) throw new Error("Not found");
  const ok = compare(password, user.hash);
  if (!ok) return { ok: false, reason: "bad-password" };

  // Older accounts keep their hash until they sign in.
  if (user.legacy) {
    await db.users.update(user.id, { legacy: false });
  }

  // Clear any failed attempts.
  await db.attempts.clear(user.id);

  // Sessions last a week.
  const expires = Date.now() + 7 * 24 * 60 * 60 * 1000;

  const session = await sessions.create(user.id);
  return { ok: true, session };
}
`;

const signInAfter = signInBefore
  .replace(
    '  if (!user) throw new Error("Not found");\n',
    '  if (!user) return { ok: false, reason: "unknown-user" };\n',
  )
  .replace(
    "  const ok = compare(password, user.hash);\n",
    "  const ok = await verify(user.hash, password);\n",
  )
  .replace(
    "  const session = await sessions.create(user.id);\n",
    '  const session = await sessions.create(user.id);\n  audit.log("sign-in", { userId: user.id });\n',
  );

const sessionAfter = lines(38, (i) =>
  i === 1
    ? 'import { randomUUID } from "node:crypto";'
    : i === 3
      ? "export async function create(userId: string) {"
      : i === 4
        ? "  const id = randomUUID();"
        : i === 5
          ? "  await db.sessions.insert({ id, userId, createdAt: new Date() });"
          : i === 38
            ? "}"
            : i === 2
              ? ""
              : `  // step ${i}`,
);

const pageBefore = lines(40, (i) => `  <Field name="field-${i}" />`);
const pageAfter = pageBefore
  .split("\n")
  .flatMap((line, i) =>
    i === 10
      ? [line, ...Array.from({ length: 76 }, (_, j) => `  <Row index={${j}} />`)]
      : i >= 20 && i < 26
        ? []
        : [line],
  )
  .join("\n");

export const files = {
  signIn: { path: "src/lib/auth/sign-in.ts", before: signInBefore, after: signInAfter, language: "ts" },
  session: {
    path: "src/lib/auth/session.ts",
    status: "added",
    before: "",
    after: sessionAfter,
    language: "ts",
  },
  page: {
    path: "src/routes/(app)/settings/security/page.tsx",
    before: pageBefore,
    after: pageAfter,
    language: "tsx",
  },
  password: {
    path: "src/lib/auth/password.ts",
    oldPath: "src/lib/crypto/password.ts",
    before: "export const rounds = 10;\nexport const pepper = env.PEPPER;\n",
    after:
      'export const rounds = 10;\nexport const pepper = env.PEPPER;\nexport const algorithm = "argon2id";\n\n',
    language: "ts",
  },
  packageJson: {
    path: "package.json",
    patch: `diff --git a/package.json b/package.json
--- a/package.json
+++ b/package.json
@@ -12,3 +12,3 @@
     "test": "vitest run",
-    "lint": "eslint .",
+    "lint": "biome check .",
     "build": "tsc -b"
`,
  },
  // Two edits of a few lines each, as `turnChanges` merges them: their numbers would count from each snippet's start.
  edited: {
    path: "src/lib/auth/sign-in.ts",
    lineNumbers: false,
    language: "ts",
    patch: `@@ -1,3 +1,3 @@
   const user = await db.users.find({ email });
-  if (!user) throw new Error("Not found");
+  if (!user) return { ok: false, reason: "unknown-user" };
   const ok = compare(password, user.hash);
@@ -1,1 +1,2 @@
   const session = await sessions.create(user.id);
+  audit.log("sign-in", { userId: user.id });
`,
  },
  binary: {
    path: "public/og-image.png",
    patch:
      "diff --git a/public/og-image.png b/public/og-image.png\nBinary files a/public/og-image.png and b/public/og-image.png differ\n",
  },
} satisfies Record<string, DiffFile>;

export const run: DiffFile[] = [files.signIn, files.session, files.page, files.password];

/** The patch of `session.ts` as it streams: its first `count` lines. */
export const streamedSession = (count: number): DiffFile => ({
  path: files.session.path,
  status: "added",
  streaming: true,
  patch: `--- /dev/null\n+++ b/${files.session.path}\n@@ -0,0 +1,38 @@\n${sessionAfter
    .split("\n")
    .slice(0, count)
    .map((line) => `+${line}`)
    .join("\n")}\n`,
});

/** Each static frame of the mockups: an id, its files and what's open. */
export const frames: { id: string; label?: string; files: DiffFile[]; open?: string[] }[] = [
  { id: "ready", files: run, open: [files.signIn.path] },
  {
    id: "partly",
    files: [
      { ...files.signIn, changes: [{ decision: "undone" }] },
      { ...files.session, decision: "kept" },
      files.page,
      files.password,
    ],
    open: [files.signIn.path],
  },
  {
    id: "reviewed",
    files: run.map((file, i) => ({ ...file, decision: i === 2 ? "undone" : "kept" })),
  },
  {
    id: "streaming",
    files: [{ ...files.signIn, streaming: false }, streamedSession(6)],
    open: [files.session.path],
  },
  { id: "single", files: [files.packageJson] },
  { id: "binary", files: [files.binary] },
];

/** A big file, `count` lines long with a change every 20 lines, for budgets. */
export const bigPatch = (count: number, extra = 0): DiffFile => {
  const body: string[] = [];
  for (let i = 1; i <= count; i++) body.push(i % 20 === 0 ? `+line ${i} changed` : ` line ${i}`);
  for (let i = 0; i < extra; i++) body.push(`+streamed ${i}`);
  const added = body.filter((line) => line.startsWith("+")).length;
  return {
    path: "src/big.ts",
    streaming: true,
    patch: `--- a/src/big.ts\n+++ b/src/big.ts\n@@ -1,${count - Math.floor(count / 20)} +1,${count - Math.floor(count / 20) + added} @@\n${body.join("\n")}\n`,
  };
};

/** A file of `count` lines with a change every 50, two of them a removed line and its edit. */
export const largeFile = (count: number): DiffFile => {
  const line = (i: number) => `export const value${i} = compute(${i}, "row ${i}");`;
  const before = Array.from({ length: count }, (_, i) => line(i + 1));
  const after = before.flatMap((text, i) => {
    if ((i + 1) % 50 !== 0) return text;
    return [text.replace("compute", "await compute"), `// Checked by change ${(i + 1) / 50}.`];
  });
  return {
    path: "src/large.ts",
    before: `${before.join("\n")}\n`,
    after: `${after.join("\n")}\n`,
    language: "ts",
  };
};

/** An added file of `count` lines, one of them long, and each a row. */
export const longFile = (count: number): DiffFile => ({
  path: "src/generated.ts",
  status: "added",
  before: "",
  after: `${Array.from({ length: count }, (_, i) =>
    i === 2 ? `const row3 = "${"long ".repeat(60)}";` : `const row${i + 1} = ${i + 1};`,
  ).join("\n")}\n`,
  language: "ts",
});

/** A block moved into an `if`, one line of it edited too, then a change that only moves spacing. */
export const spacingFile: DiffFile = {
  path: "src/spacing.ts",
  before: `start();
const a = 1;
const b = 2;
send(a, b);
${Array.from({ length: 12 }, (_, i) => `step(${i});`).join("\n")}
call( a );
end();
`,
  after: `start();
if (ready) {
  const a = 1;
  const b = 3;
  send(a, b);
}
${Array.from({ length: 12 }, (_, i) => `step(${i});`).join("\n")}
call(a);
end();
`,
  language: "ts",
};

/** Colors `const` and `export`, and records how many lines each request held. */
export const createHighlighter = () => {
  const requests: number[] = [];
  const highlight: Highlight = async (code) => {
    requests.push(code.split("\n").length);
    return code
      .split(/\b(const|export)\b/)
      .filter(Boolean)
      .map((content) =>
        content === "const" || content === "export"
          ? { content, color: "light-dark(rgb(120, 60, 200), rgb(190, 160, 255))" }
          : { content },
      );
  };
  return { requests, highlight };
};

/** `?case=split` and `?case=long`: `?case=view` with these parameters. */
export const viewCases: Record<string, URLSearchParams> = {
  split: new URLSearchParams("file=spacing&layout=split"),
  long: new URLSearchParams("file=long&lines=1000"),
};

/** The view `?layout=`, `?wrap` and `?space` ask for. */
export const viewOf = (params: URLSearchParams): DiffView => ({
  layout: params.get("layout") === "split" ? "split" : "unified",
  wrap: params.has("wrap"),
  ignoreWhitespace: params.has("space"),
});

/** The files `?case=view` shows: `?file=long` or `spacing`, else a large one, `?lines=` long. */
export const viewFile = (params: URLSearchParams): DiffFile => {
  const count = Number(params.get("lines") ?? 5000);
  if (params.get("file") === "spacing") return spacingFile;
  return params.get("file") === "long" ? longFile(count) : largeFile(count);
};

/** Each call a host's `onKeep` or `onUndo` got. */
export type DiffCall = DiffTarget & { action: "keep" | "undo"; reason: string; source: string };

export type DiffHandle = {
  calls: DiffCall[];
  /** Resolves the oldest pending call. */
  resolve(): void;
  /** Rejects the oldest pending call. */
  reject(): void;
  /** Reports a decision, as a host does once it applied one. */
  decide(path: string, decision: DiffDecision, change?: number): void;
  setFiles(files: DiffFile[]): void;
  opens: { open: string[]; reason: string }[];
};

/**
 * The host every layer's live page runs: `onKeep` and `onUndo` record each call and wait for the test to settle it,
 * and `decide` writes the decision into the files as a host would.
 */
export function createDiffHost(get: () => DiffFile[], set: (files: DiffFile[]) => void) {
  const pending: { resolve: () => void; reject: () => void }[] = [];
  const handle: DiffHandle = {
    calls: [],
    resolve: () => pending.shift()?.resolve(),
    reject: () => pending.shift()?.reject(),
    decide: (path, decision, change) =>
      set(
        get().map((file) => {
          if (file.path !== path) return file;
          if (change === undefined) return { ...file, decision };
          const changes = [...(file.changes ?? [])];
          changes[change] = { decision };
          return { ...file, changes };
        }),
      ),
    setFiles: set,
    opens: [],
  };
  const call = (action: "keep" | "undo") => (target: DiffTarget, details: DiffActionDetails) => {
    handle.calls.push({ action, ...target, reason: details.reason, source: details.source });
    return new Promise<void>((resolve, reject) =>
      pending.push({ resolve, reject: () => reject(new Error("x")) }),
    );
  };
  return {
    handle,
    onKeep: call("keep"),
    onUndo: call("undo"),
    onOpenChange: (open: string[], details: { reason: string }) =>
      handle.opens.push({ open, reason: details.reason }),
  };
}

/** A thread on an added line, a resolved one on a removed line, and one whose line has left the diff. */
export const commentThreads: DiffThread[] = [
  {
    id: "unknown-user",
    path: "src/lib/auth/sign-in.ts",
    side: "new",
    line: 21,
    comments: [
      { id: "c1", body: "Should this say `unknown-user` to the form?", author: { id: "ada", name: "Ada" } },
      {
        id: "c2",
        body: "Yes, the form shows a sign-up link for it.",
        author: { id: "agent", name: "Agent" },
      },
    ],
  },
  {
    id: "compare",
    path: "src/lib/auth/sign-in.ts",
    side: "old",
    line: 22,
    resolved: true,
    comments: [{ id: "c3", body: "`compare` wasn't constant time.", author: { id: "ada", name: "Ada" } }],
  },
  {
    id: "gone",
    path: "src/lib/auth/sign-in.ts",
    side: "new",
    line: 400,
    comments: [{ id: "c4", body: "This line moved away.", author: { id: "ada", name: "Ada" } }],
  },
];

/** Each call a host's `onComment` got. */
export type CommentCall = DiffCommentDraft & { reason: string; source: string };

export type CommentHandle = {
  calls: CommentCall[];
  resolves: (DiffResolveTarget & { reason: string })[];
  /** Settles the oldest pending comment, adding it to `threads` as a host would. */
  resolve(): void;
  reject(): void;
};

/** The host every layer's comments page runs: comments wait for the test, Resolve applies at once. */
export function createCommentHost(get: () => DiffThread[], set: (threads: DiffThread[]) => void) {
  const pending: { resolve: () => void; reject: () => void }[] = [];
  const handle: CommentHandle = {
    calls: [],
    resolves: [],
    resolve: () => pending.shift()?.resolve(),
    reject: () => pending.shift()?.reject(),
  };
  const add = ({ threadId, body, path, side, line, startLine }: DiffCommentDraft) => {
    const id = `c${handle.calls.length + 10}`;
    const threads = get();
    set(
      threadId
        ? threads.map((thread) =>
            thread.id === threadId ? { ...thread, comments: [...thread.comments, { id, body }] } : thread,
          )
        : [
            ...threads,
            { id: `t${id}`, path, side, line, ...(startLine && { startLine }), comments: [{ id, body }] },
          ],
    );
  };
  return {
    handle,
    onComment: (draft: DiffCommentDraft, details: DiffCommentDetails) => {
      handle.calls.push({ ...draft, reason: details.reason, source: details.source });
      return new Promise<void>((resolve, reject) =>
        pending.push({
          resolve: () => {
            add(draft);
            resolve();
          },
          reject: () => reject(new Error("x")),
        }),
      );
    },
    onResolve: (target: DiffResolveTarget, details: DiffCommentDetails) => {
      handle.resolves.push({ ...target, reason: details.reason });
      set(
        get().map((thread) =>
          thread.id === target.threadId ? { ...thread, resolved: target.resolved } : thread,
        ),
      );
    },
  };
}
