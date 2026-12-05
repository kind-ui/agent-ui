# Agent UI run runtime Implementation Plan

> **Superseded** on 2026-12-05 by [`2026-12-05-agent-ui-ai-sdk-native.md`](2026-12-05-agent-ui-ai-sdk-native.md). Don't implement it.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Each task is one session and one PR.

**Goal:** A framework-free thread and run runtime in core, with a message tree (edit, regenerate, branches, rewind), runs with status and elapsed time, a queue, threads with persistence, attachments and resume. The AI SDK backend comes first, ACP second. Every render layer reads it through the same store.

**Architecture:**

- The contracts (`ThreadBackend`, `RunState`, the adapters) are types in `packages/agent-ui/src/types/runtime.ts`, so `core` and the adapters both implement them without importing each other.
- The runtime is flat files in `packages/agent-ui/src/core/` (`runtime-store.ts`, `runtime-tree.ts`, `runtime-run.ts`, `runtime.ts`), exported from `./core`.
- Backends: `adapters/ai-sdk/backend.ts` over today's `createChatView`, and a new `adapters/acp/` entry.
- Each layer adds a `runtime` registry item: store glue and `RuntimeConversation`, `RuntimeComposer`, `RuntimeThreadList`. `ai-chat` is rebuilt on it with its API unchanged.
- Nothing adds a primitive, token or stylesheet.

**Tech Stack:**

- AI SDK as pinned: `ai@7.0.173`, `@ai-sdk/react@4.0.177`, `@ai-sdk/vue@4.0.173`, `@ai-sdk/svelte@5.0.173`.
- ACP: `@agentclientprotocol/sdk@2.12.1` (dev pin; optional peer `>=2.12.1 <3`), and `ws` for the bridge example only.
- Testing: `ai/test`'s `MockLanguageModelV4` through the shared mock agent, recorded ACP sessions, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-agent-ui-run-runtime.md` (D1 to D16). Also read:

- `AGENTS.md`: Verification policy, the streaming UX checklist, "Framework layers: shared interfaces", and the "AI SDK chat view", "`ai-chat` in five layers", "Approval policies" and "Typed tool renderers" notes.
- `docs/superpowers/specs/2026-12-03-agent-ui-ai-sdk-bindings.md`, whose behavior this phase keeps.
- `docs/design-principles.md`.

## Global Constraints

- **One at a time.** Tasks run in order, one session each, never in parallel. Each PR is based on the previous task's branch (a linear stack). Inside a session, subagents may take one layer each once the core API is fixed; the session owner integrates shared files once.
- **GitHub.** Actions is off. Run every check locally. Push once per task, then open one PR. On a failed push or `gh` call, stop and report it: no retries, no polling.
- **Layer rules.**
  - `types/runtime.ts` imports nothing at runtime.
  - The `core/runtime-*.ts` files import `types` and `@ui-sdk/core` only.
  - `adapters/ai-sdk` and `adapters/acp` import `types` and their SDK's types only, never `core`.
  - The layers' `runtime` files are composition files (the guard's `COMPOSITION` list), as `ai-chat` is.
- **No new UI.** No primitive, token, stylesheet or custom element. The one component change is Confirmation's Always deny (Task 7). A missing look goes in the PR body as a component gap.
- **Tests.** Fixtures, the mock agent, recorded ACP sessions and fixed clocks only: no live model, no agent process, no keys, no timing sleeps.
- **Repo hygiene.** Never name an outside library or product in code, docs, tests or PRs (the backends' own SDKs excepted). No sparkle icons. Focus rings only for keyboard.
- **Docs.** One page per task with React, Vue, Svelte, Solid and Web Components tabs; every live example runs the code it shows. Write with `write-docs` and `fumadocs`.
- **Ports.** Task *n* uses `KIND_FIXTURE_PORT_BASE=58n0` (Task 1 `5810`, Task 2 `5820`, …).
- **Node.** `~/.nvm/versions/node/v22.23.5`.

## Review Focus

- **No message is lost.** Edit and regenerate keep the original as a sibling; a host `setMessages` that drops the tail becomes a branch, not a deletion. Tasks 1 and 3.
- **Switching is refused mid-run.** The branch picker is disabled while the thread runs. Tasks 1 and 4.
- **Runs keep going off screen.** Switching threads never stops a run, and the row shows "Needs you" when its approval arrives. Task 5.
- **Stop with resume.** Stop calls the host's stop endpoint first; without one, development warns once. Task 3.
- **0.10 hosts don't change.** Every `ai-chat` example from 0.10 compiles and passes its spec unchanged. Task 4.
- **Streaming cost.** A chunk among 500 messages and 20 threads renders only the last row's parts. Task 4.

---

## Task routine

Every task ends with these steps.

- [ ] **Changeset.** `npm run changeset`: a minor change to `@kind-ui/agent-ui`, written for hosts.
- [ ] **AGENTS.md.** One bullet under "UI SDK API notes" for what the task decided that the spec doesn't say.
- [ ] **Published skill.** Update `packages/agent-ui/skills/agent-ui/references/` where the task changes how a host wires a backend; run `npm run build:skill` if catalog entries changed.
- [ ] **Screenshots.** The task's docs example in light and dark, at 1280 and 390 px, nothing focused, into `artifacts/screenshots/`. Run `web-interface-guidelines` on the render files (tasks that touch them).
- [ ] **Finish.** Run `unslop`, then `expert-review` for the experts `node scripts/expert-scope.mjs --base <previous task branch>` names. Then hand one `npm run check` run to a subagent, with the task's port. Expected: PASS.
- [ ] **Commit, push once, PR.** A conventional title such as `feat(runtime): message tree`, based on the previous task's branch (Task 1: `main`). The PR body lists what was checked in a browser and what wasn't.

---

### Task 1: Contracts, store and message tree

Spec D1, D2, D3, D5.

**Files:**

- **Create:** `packages/agent-ui/src/types/runtime.ts`; `packages/agent-ui/src/core/runtime-store.ts`; `packages/agent-ui/src/core/runtime-tree.ts`; `packages/agent-ui/tests/core/runtime-tree.test.mjs`.
- **Modify:** `packages/agent-ui/src/types/index.ts`, `packages/agent-ui/src/core/index.ts` (exports); `docs/superpowers/specs/2026-11-14-agent-ui-design.md` §1 (the non-goal line, D1); `AGENTS.md` layer table (runtime files).

Steps:

- [ ] **Failing tests first.** `runtime-tree.test.mjs` over plain neutral messages:
  - reconcile: equal ids keep their objects; a differing id makes a sibling branch under the shared parent and keeps the old rest;
  - same-id replacement: a user message changed under its id outside a run keeps its old version as `<id>:<n>`; an assistant message, or anything in the run in flight, updates in place;
  - `edit` and `regenerate` plans (the path to hand `setHistory`, the new sibling's parent);
  - `switchBranch` follows the last chosen child to a leaf and reports the path;
  - `rewind` moves `head` to a user message's parent and returns its draft;
  - `branches[id]` index and count;
  - export, then import, gives an equal tree; import rejects a child before its parent.

  Run `npm run test:unit -- --test-name-pattern "message tree"`. Expected: FAIL.
- [ ] **Implement** `RuntimeStore` (immutable snapshots, one notify per microtask) and `createMessageTree` as D3 and D5 say. The tree is pure: it returns paths for the runtime to hand a backend and never calls one. Re-run. Expected: PASS.
- [ ] **Types.** `ThreadBackend`, `BackendSnapshot`, `BackendCapabilities`, `RunStatus`, `RunState`, `RuntimeDraft` (raw and uploaded attachments), `RuntimeDecision`, `StoredTree`, `ThreadListAdapter`, `HistoryAdapter`, `AttachmentAdapter`, exactly as the spec's D4 to D10 show. `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Size.** Add an `imports` line for `createMessageTree` in `size-budget.json` from the measured number; `npm run check:size`. Expected: PASS.
- [ ] Task routine (no screenshots, no docs page: nothing renders yet).

### Task 2: Runs, queue and the thread runtime

Spec D4, D6, D7, D8 (generic part). Based on Task 1's branch.

**Files:**

- **Create:** `packages/agent-ui/src/core/runtime-run.ts`; `packages/agent-ui/src/core/runtime.ts`; `packages/agent-ui/tests/core/runtime.test.mjs`; `packages/agent-ui/tests/fixtures/shared/fake-backend.ts` (a scripted `ThreadBackend` with every capability switchable).
- **Modify:** `packages/agent-ui/src/core/index.ts`, `size-budget.json`.

Steps:

- [ ] **Failing tests first** over the fake backend, with a fixed clock:
  - every row of D6's status table, in order of precedence: Stop with an open approval reads `cancelled` and the approval `cancelled`; an error with an open approval reads `error`; `length` offers Continue;
  - one run from send through an approval and its follow-up to complete (same `id`, `startedAt` kept, `endedAt` set once);
  - `lastActivityAt` moves on each backend change while running and not after;
  - steps become `StepGroupItem`s with `kind` and `target`;
  - D7: `send` settles on acceptance, not at the turn's end; a send while running queues; the queue drains on complete and holds on `awaiting-approval` until it's answered; after `error` or `cancelled` it holds until the person's next send, which goes first, and drains after that run; a thread with drafts and no active run reads `queued`; `queue.send` sends now; `queue.edit` returns the draft; `onSteer` with `"queue"` queues and with `"steer"` calls `steer`, or stops then sends;
  - `edit`, `regenerate` and `switchBranch` call `setHistory` with the tree's path, and are `undefined` without the capability; `switchBranch` rejects while running;
  - `update()` makes a non-notifying backend's change visible; `dispose` disposes the backend.

  Run `npm run test:unit -- --test-name-pattern "runtime"`. Expected: FAIL.
- [ ] **Implement** `createThreadRuntime` for one thread (`threads` and `history` come in Task 5): the store state of spec §4, `send`/`steer` settling on acceptance and the rest on the backend call, missing capabilities as `undefined`. Re-run. Expected: PASS.
- [ ] **Size.** Add the `createThreadRuntime` `imports` line; `npm run check:size`. Expected: PASS.
- [ ] Task routine (no screenshots, no docs page).

### Task 3: The AI SDK backend

Spec D11, D12, D8 (AI SDK), D15 (AI SDK unit). Based on Task 2's branch.

**Files:**

- **Create:** `packages/agent-ui/src/adapters/ai-sdk/backend.ts`; `packages/agent-ui/tests/core/ai-sdk-backend.test.mjs`.
- **Modify:** `packages/agent-ui/src/adapters/ai-sdk/{chat,index}.ts` (`ChatLike` gains optional `setMessages` and `resumeStream`); `tests/fixtures/shared/ai-sdk.ts` (a fake `reconnectToStream`); `tests/types/with-ai/adapter.ts`; `apps/docs/content/docs/adapters/ai-sdk.mdx`.

Steps:

- [ ] **Failing tests first**, through the shared mock agent and a real `AbstractChat` wrapped in `createThreadRuntime(aiSdkBackend(chat))`:
  - edit a user message: the original stays a sibling, the new one has a new id, and the chat's `messages` is the new path;
  - regenerate: likewise for the assistant message;
  - switch back: the chat's `messages` is the old path, and the next send continues from it;
  - `setHistory` through `setMessages` (React shape), a Vue `ShallowRef` and the `AbstractChat` setter;
  - a getter source (`aiSdkBackend(() => chat)`) reads the newest object on every `update()`, so a React-shaped source that's replaced each render never reads stale fields;
  - the logical turn: with a deferred `sendAutomaticallyWhen`, the run stays `running` across `ready` and the automatic request, and a queued draft doesn't send in between;
  - `backend.onFinish` passed into the chat gives `length` (Continue offered); without it, `length` reads `complete`;
  - stop: the run reads `cancelled`; with `stop` given it's called before `chat.stop()`; with `resume` on and no `stop`, one development warning;
  - `reconnect` calls `resumeStream()`, and a 204 leaves the run `complete`;
  - an approval makes the run `awaiting-approval`; a failed continuation retries through `resumeTurn` (0.10's behavior, kept);
  - a host `sendMessage({ messageId })` outside the runtime keeps the old user message as a sibling (D5's same-id rule, end to end).

  Run `npm run test:unit -- --test-name-pattern "AI SDK backend"`. Expected: FAIL.
- [ ] **Implement** `aiSdkBackend` over `createChatView` as D12 says. Every 0.10 test stays green: `npm run test:unit`. Expected: PASS.
- [ ] **Types.** In `tests/types/with-ai/adapter.ts`, `aiSdkBackend(useChatReturn)`, a Svelte-shaped `Chat` and a Vue-shaped return each give a `ThreadBackend<UIMessage>`; `tests/types/no-ai` still compiles. `npm run typecheck`. Expected: PASS.
- [ ] **Docs.** `adapters/ai-sdk.mdx` documents `aiSdkBackend`, its `stop` option and the resume caveat. `node --test scripts/tests/docs.test.mjs && npm run build:docs`. Expected: PASS.
- [ ] Task routine (no screenshots).

### Task 4: Layer bindings, and `ai-chat` on the runtime

Spec D3 (layers), D14, D15 (browser, budgets), D16 (`runtime`, `branches`, `ai-sdk-chat`). Based on Task 3's branch. The largest task: if review grows past one sitting, split at the React / other-layers line into two stacked PRs, keeping the docs with the second.

**Files:**

- **Create:**
  - `packages/agent-ui/src/react/runtime.tsx`, `packages/agent-ui/src/vue/runtime.ts`, `packages/agent-ui/src/svelte/runtime/{index.ts,RuntimeConversation.svelte,RuntimeComposer.svelte,store.svelte.ts}`, `packages/agent-ui/src/solid/runtime.tsx`, `packages/agent-ui/src/web/runtime.ts`.
  - Fixture cases `packages/agent-ui/tests/fixtures/{react,web,vue,svelte,solid}/cases/runtime.*`.
  - `tests/browser/wave-6/runtime.spec.ts`; `runtime` entries in `tests/browser/budgets/<layer>.ts`.
  - Registry consumers `registry/consumers/{vue,svelte,solid}/items/runtime.*` and entries in `registry/consumers/{react.tsx,web.ts}`.
  - Docs: `apps/docs/content/docs/guides/{runtime,branches}.mdx` and `apps/docs/examples/guides/{runtime,branches}.{tsx,vue,svelte,solid.tsx,web.ts}`.
- **Modify:** each layer's `ai-chat` (one-thread runtime inside, API unchanged); `scripts/check-ui-sdk-usage.mjs` (`COMPOSITION`); `registry/catalog.mjs`, `registry/layers/*.mjs`; `tests/fixtures/shared/parity.ts`; `scripts/affected-specs.mjs`; `apps/docs/content/docs/guides/{ai-sdk-chat.mdx,meta.json}`.

Steps:

- [ ] **Guard first.** Add the `runtime` files to `COMPOSITION`; a `runtime` file that writes `tabIndex` still fails. `npm run test:scripts`. Expected: PASS.
- [ ] **Extract part rendering.** In React, move `ai-chat`'s part mapping into a neutral `RuntimeMessageParts` over `Message` that draws every `Step` kind (tool, reasoning, plan, terminal, subagent); `ChatMessageParts` becomes a typed wrapper over it, so `ai-chat` depends on `runtime`. The 0.10 `ai-chat.spec.ts` stays green: `KIND_LAYERS=react npx playwright test tests/browser/wave-6/ai-chat.spec.ts`. Expected: PASS.
- [ ] **React.** `useRuntime(runtime, select)` on `useSyncExternalStore`; `RuntimeConversation` and `RuntimeComposer` per D14, Message wired to `edit`, `regenerate`, `switchBranch`, `retry`, `resumeTurn`, with `lastActivityAt` and `durationSeconds`; Queue docked in the composer. Rebuild `ai-chat` on it. Fixture `?c=runtime&case=<script>` and the spec, React first:
  - edit makes "2 of 2", the picker returns to "1 of 2", the picker is disabled while running;
  - regenerate makes a sibling;
  - a send while running shows in Queue, then sends when the run ends;
  - Stop reads "Stopped"; an approval shows "Waiting for approval" and the run resumes after Approve;
  - every 0.10 `ai-chat.spec.ts` case passes unchanged.

  Run `KIND_LAYERS=react npx playwright test tests/browser/wave-6/runtime.spec.ts tests/browser/wave-6/ai-chat.spec.ts`. Expected: PASS.
- [ ] **The other four layers**, one subagent each, given D3, D14 and the React file as the reference: Vue (`shallowRef`), Svelte (`createSubscriber`), Solid (signal), Web (`bindRuntime(runtime, { conversation, composer })` returning `{ update, destroy }`). Each passes `KIND_LAYERS=react,<layer> npx playwright test tests/browser/wave-6/runtime.spec.ts tests/browser/wave-6/ai-chat.spec.ts tests/browser/parity.spec.ts tests/browser/hydration.spec.ts`. Expected: PASS.
- [ ] **Budgets.** A chunk among 10 and 500 messages renders only the last row's parts (React, Vue) or writes only the last row's parts (Svelte, Solid, Web). `npx playwright test tests/browser/wave-1/budgets.spec.ts`. Expected: PASS.
- [ ] **Registry.** `runtime`, `runtime-vue`, `-svelte`, `-solid`, `-web` items; `ai-chat` items gain `runtime` in `registryDependencies`. `npm run build:registry && npm run check:registry-consumers`. Expected: PASS.
- [ ] **Docs.** `guides/runtime.mdx` (the store, the backend contract, runs) and `guides/branches.mdx` (edit, regenerate, switch, rewind), each with a live example; `guides/ai-sdk-chat.mdx` gains "From one chat to threads". `node --test scripts/tests/docs.test.mjs && npm run build:docs && npm run check:docs`. Expected: PASS.
- [ ] Task routine.

### Task 5: Threads, persistence and runs in the background

Spec D9, D6 (off-screen runs), D11 (resume on open), D16 (`threads`). Based on Task 4's branch.

**Files:**

- **Modify:** `packages/agent-ui/src/core/runtime.ts`; each layer's `runtime` file (adds `RuntimeThreadList`, and Checkpoint's `"conversation"` restore through `rewind`); the `runtime` fixture cases and `tests/browser/wave-6/runtime.spec.ts`; `tests/fixtures/shared/fake-backend.ts`.
- **Create:** `packages/agent-ui/src/core/runtime-idb.ts`; `packages/agent-ui/tests/core/runtime-threads.test.mjs`; `apps/docs/content/docs/guides/threads.mdx` and `apps/docs/examples/guides/threads.{tsx,vue,svelte,solid.tsx,web.ts}`.

Steps:

- [ ] **Failing tests first:**
  - `threads` lists through the adapter and pages with `cursor`; a missing adapter method leaves its action `undefined`;
  - switching keeps the old thread's run going, and its `Thread.status` follows (`running` → `awaiting-approval` with `waitingSince` → `complete` with `unread`);
  - opening the thread clears `unread`; the idle backend of a left thread is disposed, a running one isn't;
  - `history.save` runs when a send is accepted, once per ended run and per branch switch, never per chunk; `load` restores the tree and `head`;
  - a server path newer than the stored tree extends it (D9), and one that diverges becomes a branch;
  - opening a thread calls `reconnect` whenever the backend has it, and a null stream (204) leaves it idle;
  - `rewind` from Checkpoint's `"conversation"` scope puts the text back in the composer's draft.

  Run `npm run test:unit -- --test-name-pattern "runtime threads"`. Expected: FAIL.
- [ ] **Implement** threads and history in `createThreadRuntime`. Re-run. Expected: PASS.
- [ ] **Layers.** `RuntimeThreadList` per layer (Thread List with `groupBy: "status"` available). Extend the browser spec on every layer: start a run in thread A, switch to B, A's row shows "Running", then "Needs you" when its approval arrives; open A, approve, it completes. `npx playwright test tests/browser/wave-6/runtime.spec.ts tests/browser/parity.spec.ts`. Expected: PASS.
- [ ] **IndexedDB default.** `core/runtime-idb.ts`: `createIndexedDBHistory({ name })` over `idb-keyval@6.3.0` (exact pin in `packages/agent-ui/package.json` `dependencies`; add it to `AGENTS.md`'s `core` import row and the main spec's). Test it with `fake-indexeddb` (dev only): save then load gives an equal tree with branches; an unavailable IndexedDB loads `null` and saves nothing. Add an `imports` line in `size-budget.json` so `createThreadRuntime` alone doesn't pull it in. `npm run test:unit && npm run check:size && npm run check:package`. Expected: PASS.
- [ ] **Docs.** `guides/threads.mdx`: the two adapters, the IndexedDB default keeping the whole tree while the AI SDK server keeps the active path, a server-side adapter for hosts that want one, resume on open. `node --test scripts/tests/docs.test.mjs && npm run build:docs && npm run check:docs`. Expected: PASS.
- [ ] Task routine.

### Task 6: Attachments

Spec D10. Based on Task 5's branch.

**Files:**

- **Modify:** `packages/agent-ui/src/core/runtime.ts`; each layer's `runtime` file (Attachments' progress and error from the runtime, Send waits); the `runtime` fixture cases and spec; `apps/docs/content/docs/guides/runtime.mdx` (an "Attachments" section).
- **Create:** `packages/agent-ui/tests/core/runtime-attachments.test.mjs`.

Steps:

- [ ] **Failing tests first:** a file uploads on add with progress; Send waits for uploads; removing a file aborts its upload (the signal fires); a failed upload keeps its chip with an error and isn't sent; without an adapter, files go to the backend as `File`s; with one, the AI SDK backend sends `files` as file parts by URL and never the `File`. Run `npm run test:unit -- --test-name-pattern "attachments"`. Expected: FAIL.
- [ ] **Implement**, then the browser case on every layer with a deferred fake upload (resolved by the test, no sleeps). `npx playwright test tests/browser/wave-6/runtime.spec.ts`. Expected: PASS.
- [ ] **Docs** section with a live example. `npm run build:docs && npm run check:docs`. Expected: PASS.
- [ ] Task routine.

### Task 7: The ACP backend and a bridge example

Spec D13, D8 (ACP), D15 (ACP), D16 (`acp`). Based on Task 6's branch.

**Files:**

- **Create:**
  - `packages/agent-ui/src/adapters/acp/{index,backend,updates,permission}.ts`;
  - `packages/agent-ui/tests/core/acp-backend.test.mjs` and `packages/agent-ui/tests/fixtures/shared/acp-sessions/*.json` (recorded `session/update` and `session/request_permission` sequences: text, thought, a read, an edit with a diff, an execute, a plan, a permission allowed, one cancelled);
  - `tests/types/with-acp/backend.ts`;
  - `apps/docs/content/docs/guides/acp.mdx`, `apps/docs/examples/guides/acp-bridge.ts`, `apps/docs/examples/guides/acp.{tsx,vue,svelte,solid.tsx,web.ts}`.
- **Modify:** `packages/agent-ui/src/core/confirmation/confirmation.ts`, `packages/agent-ui/src/core/approval.ts` and each layer's Confirmation and Tool render files (Always deny); `packages/agent-ui/package.json` (`./adapters/acp` export, optional peer `@agentclientprotocol/sdk >=2.12.1 <3`, dev pin `2.12.1`); `scripts/check-package.mjs` (the new entry, compiled with and without the SDK); `size-budget.json`; each layer's `runtime` file (Diff for ACP `edit` diffs, Terminal for `execute`).

Steps:

- [ ] **Spike first, ten minutes:** confirm `@agentclientprotocol/sdk@2.12.1`'s stable entry bundles for the browser with Vite (no `node:` imports), as §0 expects. If it doesn't, the backend keeps its structural `AcpConnectionLike` and the example builds the client from the SDK's stream API in a worker-free page; note the result in the PR.
- [ ] **Failing tests first**, replaying each recorded session through an in-memory connection: every row of the D13 table; `stopReason` to `ended`; D8's option table (`allow_always`'s and `reject_always`'s `name` become the scope words; `reject_always` answers through Always deny); `session/cancel` answers open permissions `cancelled` and the approval reads `cancelled`; `session/load` replay becomes the stored path; `capabilities.branches` is `false`. Run `npm run test:unit -- --test-name-pattern "ACP"`. Expected: FAIL.
- [ ] **Always deny.** Confirmation gains `onAlwaysDeny`, shown only when set, recording `{ approved: false, always: true, scope }`; `approvalLabel` words the outcome ("Always denied … "). Core unit cases, then each layer's Confirmation and Tool pass it through; `npx playwright test tests/browser/wave-3/confirmation.spec.ts` on every layer, with a new case for the choice and its outcome. Expected: PASS.
- [ ] **Implement** the adapter. Re-run. Expected: PASS. `npm run typecheck && npm run check:package && npm run check:size`. Expected: PASS.
- [ ] **Bridge example.** `acp-bridge.ts`: spawn the agent command given on the command line, relay newline-delimited JSON-RPC over one WebSocket on `127.0.0.1`, no `fs` or `terminal` capability. It isn't run in tests. The browser fixture (React and Web) replays a recorded session through the in-memory connection and checks Diff, Terminal, Plan and a permission on screen. `KIND_LAYERS=react,web npx playwright test tests/browser/wave-6/runtime.spec.ts`. Expected: PASS.
- [ ] **Docs.** `guides/acp.mdx`: the backend, the mapping table, the bridge with its limits (local only, one session, no auth), and that ACP threads have no branches until `session/fork` lands. The live preview replays a recorded session. `node --test scripts/tests/docs.test.mjs && npm run build:docs && npm run check:docs`. Expected: PASS.
- [ ] Task routine.

---

## Self-Review Notes

- **Every spec decision has a task:** D1, D2, D3, D5 → Task 1; D4, D6, D7, D8 → Task 2; D8 (AI SDK), D11, D12 → Task 3; D14, D15 browser, D16 runtime and branches → Task 4; D9, D11 (open) → Task 5; D10 → Task 6; D8 (ACP), D13, D16 acp → Task 7.
- **Coordinator defaults** (spec §10) are built in: the IndexedDB history in Task 5, the queue holding after a failure in Task 2, and Always deny and the plain WebSocket relay in Task 7. The user can still change any of them; a task that starts after a change follows the PR thread.
- **Workflow SDK** has no task: it waits for the `ai` pin to reach 7.1.1 and gets its own spec (spec §9).
- **The timeline engine** (follow, anchoring, paging, folding) is phase 2; nothing here changes Conversation's scrolling.
