# Agent UI on the AI SDK Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Each task is one session and one PR.

**Goal:** Agent UI's components run on the AI SDK as it ships: its chat, queue, steering, approvals, resumable and durable streams, and coding-agent harnesses. Agent UI adds thin bindings, coding-agent presets, run summaries, a thread list over the host's store, and branches.

**Architecture:**

- New code is in `packages/agent-ui/src/adapters/ai-sdk/` (framework-free, `ai` types only) and each layer's `ai-chat` composition files.
- No store, backend contract, queue or protocol client of our own (spec D1).
- No new primitive, token or stylesheet unless a task names one.

**Tech Stack:**

- AI SDK on the `7.1.1` line: `ai@7.1.1`, `@ai-sdk/react@4.0.196`, `@ai-sdk/vue@4.0.191`, `@ai-sdk/svelte@5.0.191`. The peer floor stays `ai@>=7.0.173 <8`.
- Dev only: `@ai-sdk/harness@1.0.203` (types and recorded streams), `@ai-sdk/workflow@2.0.123` (Task 7), `just-bash@3.6.2` (Task 3 examples).
- Testing: `ai/test`'s `MockLanguageModelV4` through the shared mock agent, recorded UI message streams, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-agent-ui-ai-sdk-native.md` (§0 claims, §2 gaps, §3 regressions R1 to R11, D1 to D9). Also read:

- `AGENTS.md`: Verification policy, the streaming UX checklist, "Framework layers: shared interfaces", and the "AI SDK chat view", "`ai-chat` in five layers", "Approval policies" and "Typed tool renderers" notes.
- `docs/superpowers/specs/2026-12-03-agent-ui-ai-sdk-bindings.md`, whose behaviour this phase keeps.

## Global Constraints

- **One at a time.** Tasks run in order, one session each, never in parallel. Each PR is based on the previous task's branch (a linear stack); Task 1 is based on `main`.
- **GitHub.** Actions is off. Run every check locally. Push once per task, then open one PR. On a failed push or `gh` call, stop and report it: no retries, no polling.
- **Layer rules.** `adapters/ai-sdk` imports `types` and `ai` types only, never `core` and never `@ai-sdk/harness` at runtime. The layers' `ai-chat` files stay composition files.
- **The SDK first.** Before writing a helper, check the installed `ai` and the docs export for one. A task that finds the SDK covers its work drops that work and says so in its PR.
- **Tests.** Fixtures, the mock agent, recorded streams and fixed clocks only: no live model, agent process, sandbox or key, and no timing sleeps.
- **Repo hygiene.** Never name an outside product as a reference in code, docs, tests or PRs (the AI SDK, its packages and the integrations the spec lists are fine). No sparkle icons. Focus rings only for keyboard.
- **Docs.** One page per task with React, Vue, Svelte, Solid and Web Components tabs; every live example runs the code it shows.
- **Ports.** Task *n* uses `KIND_FIXTURE_PORT_BASE=59n0` (Task 1 `5910`, Task 2 `5920`, …).

## Review Focus

- **Plain `useChat` still works.** Every 0.10 `ai-chat` example compiles and passes unchanged. All tasks.
- **No message lost.** Steering parts, queued messages and branches never drop text. Tasks 1, 2 and 6.
- **Capability follows the host.** No Steer without `steer`, no Always allow on a built-in, no Send now without a queue. Tasks 1 to 3.
- **Streaming cost.** A chunk among 500 messages renders only the last row's parts. Tasks 1, 4 and 5.

---

## Task routine

Every task ends with these steps.

- [ ] **Changeset.** `npm run changeset`: a minor change to `@kind-ui/agent-ui`, written for hosts.
- [ ] **AGENTS.md.** One bullet under "UI SDK API notes" for what the task decided that the spec doesn't say.
- [ ] **Published skill.** Update `packages/agent-ui/skills/agent-ui/references/` where the task changes how a host wires the AI SDK; run `npm run build:skill` if catalog entries changed.
- [ ] **Screenshots.** The task's docs example in light and dark, at 1280 and 390 px, nothing focused, into `artifacts/screenshots/`.
- [ ] **Finish.** Run `unslop`, then `expert-review` for the experts `node scripts/expert-scope.mjs --base <previous task branch>` names. Hand one `npm run check` run to a subagent with the task's port. Expected: PASS.
- [ ] **Commit, push once, PR.** A conventional title, based on the previous task's branch. The body states the developer outcome (before and after against plain `useChat`) and what was checked in a browser.

---

### Task 1: AI SDK 7.1 alignment and adapter fixes

Spec §3 R1 to R6, R8, R11; D3.

**Developer outcome.**
- Before: a host on `ai@7.1.1` (which `@ai-sdk/harness` and `@ai-sdk/workflow` install) runs code we never tested. A steered message shows nothing, and a client tool can't be answered from Tool.
- After: tests run the `ai` hosts install. A steered message reads as the user's turn where the model saw it. `actions.answer(toolCallId, output)` answers any client tool.

**Files:**

- **Modify:**
  - `package.json`, `packages/agent-ui/package.json` (dev pins; peer floor unchanged), `package-lock.json`.
  - `packages/agent-ui/src/adapters/ai-sdk/{chat.ts,parts.ts,rules.ts,types.ts}`.
  - Each layer's `ai-chat` (pass `addToolOutput` through).
  - `scripts/check-package.mjs` (type tests against `ai@7.0.173`).
- **Create:** `packages/agent-ui/tests/core/ai-sdk-steering.test.mjs`.

Steps:

- [ ] **Failing tests first:**
  - a mock stream with `steering-message` maps to three messages with stable ids (D3), and a chunk after it keeps the earlier two objects;
  - `addToolOutput` passes through `actions.answer`;
  - an automatic approval with `reason` "Always allowed in this chat" reads `always` with that scope from the part alone (R4);
  - `always` on a `providerExecuted` call is ignored, and development warns once (R5);
  - an expiry denial continues a turn whose mock agent waits on it (R6).
- [ ] **Pins.** Move `ai` and `@ai-sdk/{react,vue,svelte}` to the 7.1.1 line. `check:package` also compiles `tests/types/with-ai` against `ai@7.0.173`.
- [ ] **Implement:**
  - `ChatLike.addToolOutput?` and `ChatActions.answer`;
  - the steering split in `read`;
  - drop the `allowed` map from `createApprovalRules`, keeping `allow`'s signature;
  - the `always` guard.
- [ ] **Docs.** On the AI SDK page: the Svelte tab's `$state.snapshot` note for in-process transports (R8), "keep `ai` and `@ai-sdk/*` on one version" (R11), and expiry being client-side (R6). Draft the upstream Svelte issue text in the PR body; the user files it.

**Proof:** the steering test, and the `ai-chat` browser spec on all five layers with a steered message.

### Task 2: Queue and steering on the AI SDK

Spec D4; R7, R9.

**Developer outcome.**
- Before: with `experimental_queue`, the host maps `experimental_queuedMessages` into its own list and its own buttons, and Composer locks while a turn runs.
- After: `ChatComposer` stays open while running. Queued messages show in the docked Queue with Send now, Edit and Remove. Passing `steer` adds Steer and Stop and send.

**Files:**

- **Modify:**
  - `adapters/ai-sdk/chat.ts`: `read` returns `queued`, and `actions` gains `removeQueued`, `sendQueuedNow`, `editQueued` and `steer`. `ChatLike` gains the optional `experimental_*` queue members and `ChatViewOptions` a `steer`.
  - Each layer's `ChatComposer` and `ChatConversation` (dock a Queue).
- **Create:** the Queue fixture case per layer; the docs recipe's server routes for `ToolLoopAgent` and `HarnessAgent`.

Steps:

- [ ] **Failing tests first:**
  - with `experimental_queue`, `submit` settles on enqueue and the composer doesn't lock (R7);
  - Edit removes and re-sends to the end;
  - Send now calls `experimental_sendQueuedMessageNow`;
  - `retry` after an error sends the continuation before queued messages (R9);
  - without the queue, behaviour is unchanged;
  - `steer` absent hides Steer, and a rejected `steer` keeps the text in the composer;
  - a delivered steer shows as a user turn (Task 1's split) with `delivery: "steering"` until its part arrives.
- [ ] **Implement** the view and actions, then each layer's binding.
- [ ] **Docs.** The queue and steering page: `experimental_queue`, and a steer route keyed by chat id that calls `steering.steer()` (or `agent.experimental_steer`). State that the queue is in memory and that `WorkflowAgent` can't steer.

**Proof:** `ai-chat` queue spec on five layers. Send three while running; the queue drains in order; Edit puts the edited message last; Stop pauses and the next send resumes.

### Task 3: Coding-agent presets

Spec D5; R5, R10.

**Developer outcome.**
- Before: a `HarnessAgent` chat renders every built-in as JSON in a generic Tool, `fileChange` and `compaction` as unknown tools, and `askUserQuestions` can't be answered.
- After: `tools={harnessTools()}`.
  - `bash` is a Terminal; `edit`, `write` and `apply_patch` are Diffs; `TodoWrite` is a Plan; `Agent` is a Subagent.
  - `askUserQuestions` is a Question that answers through `addToolOutput`.
  - File changes and compaction are compact rows.

**Files:**

- **Create:**
  - `adapters/ai-sdk/harness.ts`: `harnessTools()`, `planTool`, `subagentTool`, `questionTool`, and the `dynamic` renderers for `fileChange` and `compaction`.
  - `packages/agent-ui/tests/fixtures/shared/harness-streams/*.json`: recorded UI message chunks for Claude Code, OpenCode and Codex shapes, written from the adapters' published input types.
  - Each layer's renderers for the new presets.
- **Modify:** `renderers.ts` (`dynamic` map, R10); `types.ts`.

Steps:

- [ ] **Failing tests first:**
  - each recorded stream maps to the expected components;
  - an `edit` streaming `old_string`/`new_string` shows a Diff that updates per chunk;
  - an unknown field falls back to Tool;
  - `nativeToolName` picks the preset when the harness name differs;
  - no preset sets `always` (R5);
  - a Question answer calls `addToolOutput` with `{ action: "answered", answers }`, and Skip with `{ action: "declined" }`;
  - a preliminary `UIMessage` output renders as the Subagent's nested parts.
- [ ] **Implement** the presets as data, reading inputs defensively. Map Claude Code's `TodoWrite` statuses and OpenCode's free strings onto Plan's.
- [ ] **Docs.** The coding agents page: a `HarnessAgent` route from the harness UI guide, `harnessTools()`, Approval Mode choosing between agents with different `permissionMode`s, and Model Control through `prepareCall`. The live example replays a recorded stream, with `just-bash` producing the Terminal output.

**Proof:** `ai-chat` harness spec replaying each recorded stream on five layers, plus a type test that `harnessTools()` fits `InferUITools<typeof agent.tools>` for a Claude Code agent.

### Task 4: Run summaries from parts

Spec D6.

**Developer outcome.**
- Before: a host derives "Working for 2 min, 3 steps, 1 needs you" from `message.parts` by hand, and Context Meter has no numbers.
- After: `summarizeTurn` gives Step Group its items and title, Status its words, and Context Meter its usage from `metadata`. The same summary feeds Thread List rows in Task 5.

**Files:**

- **Create:** `adapters/ai-sdk/summary.ts`; `tests/core/ai-sdk-summary.test.mjs`.
- **Modify:** `parts.ts` (keep `step-start` boundaries as step indexes on tool steps); each layer's `ChatConversation` (an optional `group` that folds a finished turn's tools into a Step Group).

Steps:

- [ ] **Failing tests first:**
  - a turn's status follows the aggregate order, with `awaiting-input` on an open approval or a client tool;
  - elapsed time comes from `metadata.createdAt` when present, and is absent otherwise (never guessed);
  - usage reads `metadata.totalUsage` or `usage`;
  - a summary keeps its object while a chunk doesn't change it.
- [ ] **Implement** and bind.
- [ ] **Docs.** The `messageMetadata` recipe that writes `createdAt` and usage.

**Proof:** the budgets spec: a chunk among 500 messages with grouping on renders only the last row's parts.

### Task 5: Threads over the host's store

Spec D7.

**Developer outcome.**
- Before: Thread List is a static list. Switching threads drops the running chat, and a row never shows "Needs you".
- After: `ChatThreads` takes a `ChatStore` and a chat factory, keeps a chat per open thread, and shows each row's run status from `summarizeTurn`. Switching never stops a run.

**Files:**

- **Create:** `adapters/ai-sdk/threads.ts` (`ChatStore`, `createThreads`); each layer's `ChatThreads`; docs recipes for the file store, Upstash `createChatHistory` and Chat SDK history.

Steps:

- [ ] **Failing tests first:**
  - `list` fills rows;
  - opening a thread loads its messages into a new chat;
  - a run in a thread left behind keeps streaming, and its row reads "Needs you" when an approval arrives;
  - `remove` and `rename` show only when the store has them;
  - `search` backs Thread Search.
- [ ] **Implement** and bind.

**Proof:** `ai-chat` threads spec on five layers with two threads: start a run, switch, approve from the row, and switch back to find the run finished.

### Task 6: Branches over `setMessages`

Spec D8. Salvages `createMessageTree` from PR #245.

**Developer outcome.**
- Before: edit and regenerate replace messages, and Message's branch controls have nothing to show.
- After: `branches` on `ChatConversation` keeps every version. "2 / 3" switches between them, and switching is refused while the chat runs.

**Files:**

- **Create:** `adapters/ai-sdk/branches.ts`, the tree from #245's `core/runtime-tree.ts` without `RuntimeStore` or the backend types, and its tests from #245's `runtime-tree.test.mjs`.
- **Modify:** `chat.ts` (edit and regenerate record siblings first); each layer's Message wiring.

Steps:

- [ ] **Port** #245's tree tests and make them pass in the new place.
- [ ] **Failing tests:**
  - edit through `sendMessage({ messageId })` keeps the old turn as a sibling;
  - regenerate keeps the old answer;
  - switching writes the path through `messages = …` (Vue `messages.value`);
  - switching while running is refused;
  - `snapshot()`/`restore()` round-trip.
- [ ] **Implement** and bind.

**Proof:** `ai-chat` branches spec on five layers: edit twice, then step through three versions.

### Task 7: Durable runs and resume

Spec D9.

**Developer outcome.**
- Before: with `WorkflowChatTransport` or `resume: true`, a dropped stream shows nothing, and Stop only disconnects.
- After: Connection Status shows reconnecting and back. Stop calls the host's `stopEndpoint` first. A reload resumes into the same message.

**Files:**

- **Modify:** `chat.ts` (a `stop` option and a `connection` state); each layer's `ChatConversation` (Connection Status).
- **Create:** docs recipe pages for `WorkflowAgent` with `WorkflowChatTransport`, and for a resumable `streamText` route with a stop endpoint.

Steps:

- [ ] **Failing tests first:**
  - a transport whose stream ends without `finish` reports reconnecting, then connected;
  - `maxConsecutiveErrors` exhausted reads offline with Retry;
  - Stop with `stop` posts the partial assistant message and then calls `chat.stop()`;
  - no reconnect after a person's Stop until the next send.
- [ ] **Implement** and bind.

**Proof:** `ai-chat` resume spec with a fixture transport that drops mid-stream.

---

## The fate of PR #245

Close it. Its three parts:

- `RuntimeStore` duplicates each framework's own reactivity over the AI SDK chat (D1).
- The backend contracts (`ThreadBackend`, `BackendSnapshot`) map one to one onto `AbstractChat`'s `sendMessage`, `regenerate`, `stop`, `resumeStream` and `addToolApprovalResponse`, so they wrap the SDK in itself.
- `createMessageTree` is the one real gap (the SDK has no branches), so Task 6 carries its code and tests into `adapters/ai-sdk/branches.ts`.

## Self-Review Notes

- Every gap in spec §2 has a task or is out of scope in §5. Every regression in §3 names its task.
- Dropped from the superseded plan: the store, runs as state, our queue, the ACP backend and bridge, and attachments (the chat already sends `FileList`).
