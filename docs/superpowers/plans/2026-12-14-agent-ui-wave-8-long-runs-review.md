# Agent UI Wave 8, long runs and review: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Each task is one session and one PR.

**Goal:** Long agent runs stay fast and navigable: a virtualized `ChatConversation` that keeps the reader's place per chat and finds any message, a changeset review under each coding turn, and usage and cost that reach Context Meter correctly from one route helper.

**Architecture:**

- Core changes are in `core/conversation/`, a new `core/change-review/`, and `types/records.ts` (`DiffFile.lineNumbers`).
- Adapter changes are in `adapters/ai-sdk/` (`chat.ts`, a new `changes.ts`, and a new server-only `usage.ts` subpath) and each layer's `ai-chat` composition files.
- No runtime, store or protocol of our own (the AI SDK phase's D1).

**Tech Stack:** UI SDK `0.1.0-beta.25` (`createVirtualizer` `keep`, `createStickToBottom` `initial`), `ai@7.1.1` (dev pin; peer floor `>=7.0.173`), `@ai-sdk/gateway` types only (dev), and Playwright count budgets.

**Spec:** `docs/superpowers/specs/2026-12-14-agent-ui-wave-8-long-runs-review.md` (§0 claims, §2 items and D1 to D15, §4 bundle, §5 perf, §8 decisions). Also read:

- `AGENTS.md`: Verification policy, the streaming UX checklist, "Framework layers: shared interfaces", and the "Conversation", "Conversation Search", "Diff", "File Tree", "AI SDK chat view", "`ai-chat` in five layers" and "Run summaries" notes.

## Global Constraints

- **Each task is based on `main`, not stacked.** A task starts only after the tasks it depends on have merged, then branches from the new `main`. The coordinator merges each PR after its own green `Check`.
- **One at a time.** One session per task; never two tasks in parallel.
- **GitHub.** Push once per task and open one PR. Never watch, poll, re-run or dispatch CI, and never edit workflows. On a failed push or `gh` call, stop and report it.
- **Stay out of parallel work.** Dependency catch-up (lockfiles) and composer agent controls (the `ChatComposer` footer) are other sessions' areas. Task 7 touches `ChatComposer` only to pass usage to its existing Context Meter, and starts after the composer-controls PR merges.
- **UI SDK first.** Focus, keys, scrolling and virtualization come from UI SDK. A new hand-written behaviour needs a spec §2 exception row first; this wave adds one, D14.
- **Tests.** Fixtures, recorded streams, the mock agent and fixed clocks only. No live model, no timing sleeps.
- **Repo hygiene.** Never name an outside product as a reference in code, docs, tests or PRs. No sparkle icons. Focus rings for keyboard only.
- **Docs.** One page per task with five framework tabs; every live example runs the code it shows.
- **Ports.** Task *n* uses `KIND_FIXTURE_PORT_BASE=60n0` (Task 1 `6010`, Task 2 `6020`, …).

## Review Focus

- **Flat cost.** Every budget in spec §5 holds at both sizes, in every layer. Tasks 2, 3, 5 and 6.
- **No lost place.** Focus, the reader's position and a search match survive streaming, switching and scrolling away. Tasks 2 and 3.
- **0.10 hosts keep working.** Routes that send `usage` or `totalUsage` by hand read as before; `virtualize={false}` renders as 0.10 does. Tasks 1, 3 and 7.
- **Capability follows the host.** No Keep or Undo without `onKeep`/`onUndo`, and no cost without `prices` or `price`. Tasks 5, 6 and 7.

## Task order

| # | Task | Depends on | Layers |
| --- | --- | --- | --- |
| 1 | Usage metadata helper and correct context fill | — | adapter only |
| 2 | Conversation keeps rows and restores position | — | core + 5 |
| 3 | `ChatConversation` virtualized by default | 2 | 5 |
| 4 | Find and position restore in `ChatConversation` | 3 | 5 |
| 5 | `turnChanges` and `DiffFile.lineNumbers` | — | adapter + core Diff + 5 |
| 6 | Change Review | 5 | core + 5 |
| 7 | Usage in the defaults | 1, composer controls | 5 |
| 8 | Changes row under a turn, and docs | 6 | 5 |

Tasks 1, 2 and 5 have no dependency, so the coordinator can take them in any order. Each still runs alone.

---

## Task routine

Every task ends with these steps.

- [ ] **Changeset.** `npm run changeset`: a minor change to `@kind-ui/agent-ui`, written for hosts.
- [ ] **AGENTS.md.** One bullet under "UI SDK API notes" for what the task decided that the spec doesn't say.
- [ ] **Published skill.** Update `packages/agent-ui/skills/agent-ui/references/` where a host's wiring changes; run `npm run build:skill` if catalog entries changed.
- [ ] **Screenshots.** The task's docs example in light and dark, at 1280 and 390 px, nothing focused, into `artifacts/screenshots/`.
- [ ] **Finish.** Run `unslop`, then `expert-review` for the experts `node scripts/expert-scope.mjs --base main` names. Hand one `npm run check` run to a subagent with the task's port. Expected: PASS.
- [ ] **Commit, push once, PR against `main`.** The body states the developer outcome (before and after against plain `useChat` or 0.10), what was checked in a browser, and the size and budget numbers before and after.

---

### Task 1: Usage metadata helper and correct context fill

Spec §2.4, D10 and D11.

**Developer outcome.**
- Before: each guide writes `messageMetadata` differently. A coding agent's multi-step turn reads as a fuller window than it is, and a turn continued after an approval loses its first stream's usage.
- After: `messageMetadata: usageMetadata({ prices })`, one line, writes everything the defaults read. Context fill is the last step's, and turn totals survive continuations.

**Files:**

- **Create:**
  - `packages/agent-ui/src/adapters/ai-sdk/usage.ts`: `usageMetadata`, `pricesFromGateway`, `UsageMetadata` and `UsagePrices`, importing `ai` types only.
  - `packages/agent-ui/tests/core/ai-sdk-usage.test.mjs`.
- **Modify:**
  - `adapters/ai-sdk/chat.ts` and `summary.ts`: `view.usage` returns `{ context, thread, cost?, currency }`; `summarizeTurn` sums `runs`.
  - `package.json` `exports` and `size-budget.json` (`./adapters/ai-sdk/usage`).
  - `apps/docs/content/docs/guides/ai-sdk-chat.mdx` and `coding-agents.mdx` (both routes use the helper).

Steps:

- [ ] **Failing tests first**, over recorded `TextStreamPart` sequences:
  - one step;
  - three steps (context = the last step's input + output; the turn's total = the sum);
  - a continuation after an approval in the same message, deep-merged as `mergeObjects` does (both runs counted);
  - cached reads and writes priced apart when their prices exist;
  - no prices, so no `cost`;
  - a host `price(part)` wins;
  - a 0.10 message with only `totalUsage`, or only `usage`, reads as today.
- [ ] **Implement:**
  - `usageMetadata` keeps a run id per call (`createdAt` plus a counter, not `Math.random`, so tests are fixed) and returns metadata on `start`, `finish-step` and `finish` only.
  - `pricesFromGateway` parses the gateway's per-token strings and skips models without `pricing`.
- [ ] **Docs.** The AI SDK page: one usage section with the route line, what each key means, and that cost needs `prices` or `price`.

**Proof:** the unit tests, and `check:package` compiling `tests/types/with-ai` against a route that uses the helper.

### Task 2: Conversation keeps rows and restores position

Spec §2.1, D3 and D4.

**Developer outcome.**
- Before: in a virtualized Conversation, a focused message scrolled out of view unmounts and focus drops to the page. Nothing can save or restore where the reader was.
- After: focus, the current search match and the streaming row stay rendered. `controller.position()` and `controller.restore(position)` save and bring back the reader's place, or the end.

**Files:**

- **Modify:**
  - `core/conversation/conversation.ts`: `keep`, `position`, `restore`, and `initial` on the stick.
  - `core/conversation-search/conversation-search.ts`: the current match's index reaches the conversation's `keep`.
  - Each layer's `conversation` render file, only if a part needs the new state.
  - `scripts/ui-sdk-exceptions.json` and the spec §2 table: the "Conversation position restore" row (D14), for `core/conversation/conversation.ts`.
- **Create:** a `?c=conversation&case=restore` fixture in each layer, with a `tests/browser/wave-1/conversation.spec.ts` section.

Steps:

- [ ] **Add the D14 exception row first**: the spec §2 table and `ui-sdk-exceptions.json`, worded as D14, so the guard accepts only `restore`'s single `scrollTop` write.
- [ ] **Failing tests first** (unit for the position math, browser for the rest):
  - Tab into row 3, scroll 200 rows down: focus stays on row 3's element;
  - stream into the last row while scrolled up: it stays rendered and its height is measured;
  - `position()` mid-row, remount, `restore()`: the same row within 1px;
  - `atEnd` restores following;
  - a key whose row is gone restores to the end.
- [ ] **Implement.** `keep` returns the focused, matched and streaming rows. `position` reads the first row in view from `virtual.items()` and the viewport's `scrollTop`. `restore` uses `scrollToIndex` with `align: "start"`, then sets `scrollTop` by the saved offset (D14), only on a `positionKey` change or a mount with a saved position, before paint, then refreshes `following`.
- [ ] **Budgets.** Add `conversationRestore` at 50 and 1,000 rows to `budgets.spec.ts` and every layer's file.

**Proof:** the restore spec in five layers, and parity on the restore page.

### Task 3: `ChatConversation` virtualized by default

Spec §2.1, D1 and D2. Depends on Task 2.

**Developer outcome.**
- Before: a 1,000-message chat mounts every message, and the host can't virtualize `ChatConversation`.
- After: it virtualizes with no props. `virtualize={false}` renders every message, as 0.10 does.

**Files:**

- **Modify:** each layer's `ai-chat` (React, Vue, Svelte, Solid, Web): `virtualize` (default `true`), `rowKey` from `branch.key ?? id`, and an estimate per row kind (user 64 px, a folded turn 96 px, answer 160 px, taken from measured fixtures).
- **Create:** `grouped-history-1000` fixtures; the `aiChatMount` and `aiChatScroll` budget cases.

Steps:

- [ ] **Measure first.** Record DOM nodes and renders at 50 and 1,000 messages with `virtualize={false}`. Record the tallest row in `grouped-history-1000` with a turn's group open, and its cost against `aiChatMount` and `aiChatScroll`. Split a turn into work and answer rows only if it fails them (D2), and say which in the PR.
- [ ] **Failing tests first:**
  - at 1,000 messages, rows rendered ≤ rows in view + 2 × overscan + kept;
  - a chunk costs `aiChatChunk` at 10 and 1,000;
  - a person's Edit and Regenerate still work on a row that was virtualized away and back;
  - server markup seeds the first rows, and hydration doesn't warn.
- [ ] **Implement** in all five layers. Rows stay keyed as today, so a chunk renders only the last row.
- [ ] **Report** long animation frames while 500 chunks stream at 1,000 messages (spec §5, not gated).

**Proof:** `aiChatMount`, `aiChatScroll` and `aiChatChunk` at both sizes in five layers; parity and hydration on `ai-chat`.

### Task 4: Find and position restore in `ChatConversation`

Spec §2.1, D4 and D5. Depends on Task 3.

**Developer outcome.**
- Before: switching threads lands at the bottom, and finding an earlier message means scrolling.
- After: switching back returns to the same place, or the end if the reader was there. `mod+f` searches every message, rendered or not.

**Files:**

- **Modify:** each layer's `ai-chat`:
  - `search` (default `true`): Conversation Search over `messageText` of each view message, sharing the conversation's controller.
  - `positionKey` (default `chat.id`): positions kept in a module `Map`, per tab.
- **Create:** the `aiChatSwitch` and `aiChatFind` budget cases; a `?c=ai-chat&case=threads-1000` fixture.

Steps:

- [ ] **Failing tests first:**
  - A → B → A restores mid-row and at the end;
  - a new chat starts at the end;
  - `mod+f` "flaky", Enter: scrolls to a message 900 rows up and marks it;
  - Escape returns focus to where it was;
  - the streaming row isn't searched until it settles;
  - `search={false}` leaves `mod+f` to the browser;
  - the agent bridge's `search` on the composed search.
- [ ] **Implement** in all five layers.
- [ ] **Docs.** The Conversation guide's "Long chats" section: virtualization, find, restore and their off switches.

**Proof:** `aiChatSwitch` and `aiChatFind` at both sizes, and the Wave 6 agent page with `ai-chat` search.

### Task 5: `turnChanges` and `DiffFile.lineNumbers`

Spec §2.2, D8.

**Developer outcome.**
- Before: a turn's edits are only separate Diffs, one per call.
- After: `turnChanges(message)` gives one `DiffFile` per path for the whole turn. A Diff of `edit` snippets no longer shows misleading line numbers.

**Files:**

- **Create:** `adapters/ai-sdk/changes.ts` (`turnChanges`, exported from the adapter index); `packages/agent-ui/tests/core/ai-sdk-changes.test.mjs`.
- **Modify:**
  - `types/records.ts` (`DiffFile.lineNumbers?: boolean`, default `true`);
  - `core/diff/rows.ts` and `view.ts` (no `data-line` when `false`);
  - `styles/diff.css`;
  - `adapters/ai-sdk/harness.ts` (`edit` sets `lineNumbers: false`).

Steps:

- [ ] **Failing tests first:**
  - two `edit`s and an `apply_patch` on one path become one file with three changes, in call order;
  - `write` after `edit` on a path is the `write`;
  - `fileChange` paths are listed with no patch;
  - a still-streaming call marks its file `streaming`;
  - steps a host renderer replaces aren't read;
  - Diff with `lineNumbers: false` writes no `data-line`, and copy still holds only code.
- [ ] **Implement** over `diffFiles` and the view's renderer lookup, so a host's own `diffTool`s count too.

**Proof:** the unit tests, and the Diff spec's new `no-line-numbers` page in five layers with parity.

### Task 6: Change Review

Spec §2.2, D6, D7 and D9. Depends on Task 5.

**Developer outcome.**
- Before: reviewing a run means a host-built file list and pane.
- After: `<ChangeReview files onKeep onUndo />` gives a file list with counts and status, the selected file's Diff, the stats, Keep all and Undo all, and keys to walk every change.

**Files:**

- **Create:**
  - `core/change-review/change-review.ts` (`changeReviewPrimitive`);
  - render files in `src/react`, `src/web`, `src/vue`, `src/svelte/change-review/` and `src/solid`;
  - `styles/change-review.css`;
  - a registry catalog entry and the layer manifest lines;
  - fixtures and `tests/browser/wave-6/change-review.spec.ts`;
  - a docs page and examples.
- **Modify:** `core/index.ts`, `agent-ui.css`, `size-budget.json` (`imports.changeReviewPrimitive`), and `tests/fixtures/shared/parity.ts`.

Steps:

- [ ] **Read first:** the `ui-sdk` skill, File Tree's and Diff's AGENTS notes, and "When not to add" in `docs/design-principles.md`.
- [ ] **Failing tests first:**
  - Tree arrows and Enter select a file;
  - `]` and `[` select the next and previous file, from the list or the diff; `n` and `p` do nothing;
  - K and U on a focused change call `onKeep`/`onUndo` with `{ path, change }`;
  - Keep all locks every undecided file until the host reports;
  - without `onKeep` and `onUndo`, no buttons and no keys;
  - 390 px stacks the list above the diff;
  - agent `select`, `next`, `keep` and `undo` match a person's;
  - `checkPattern` on the tree;
  - hydration.
- [ ] **Implement** core, then React (reference), then Web, Vue, Svelte and Solid.
- [ ] **Budgets:** `changeReviewSelect` and `changeReviewKeepAll` at 5 and 50 files.
- [ ] **Component routine** (AGENTS.md): screenshots, `impeccable` audit and critique, and `web-interface-guidelines`.

**Proof:** the Change Review spec in five layers, parity, hydration, agent conformance and both budgets.

### Task 7: Usage in the defaults

Spec §2.4, D10, D12 and D13. Depends on Task 1 and on the composer-controls PR.

**Developer outcome.**
- Before: Context Meter shows the newest answer's usage only, with no cost and no thread totals. Run summaries compute usage that nothing draws.
- After, with the Task 1 helper on the route and `contextSize` passed:
  - Context Meter shows the right fill, plus the thread's tokens and cost in its details;
  - `useChatThreads` rows carry `usage` and `cost`;
  - `ChatConversation usage` adds "12.3k tokens · $0.04" to each answer's meta.

**Files:**

- **Modify:**
  - each layer's `ai-chat`: `ChatComposer` passes `view.usage` to its existing Context Meter (`used` = context, `usage` = thread, `cost`); `ChatConversation` gains `usage` (off by default, on with `harnessTools()`, D15); with a Model Control in the composer, Context Meter's size is its chosen context window, else the model's default, and an explicit `contextSize` wins (D12);
  - `adapters/ai-sdk/threads.ts`: rows gain `usage` and `cost`.

Steps:

- [ ] **Failing tests first**, from a recorded three-step stream through the helper:
  - Context Meter's percentage uses the last step;
  - the details list the thread's input, output, cached and reasoning tokens and the cost;
  - a route without the helper reads as 0.10;
  - a thread row's totals;
  - `usage` on an answer's meta;
  - a chunk still costs `aiChatChunk`.
- [ ] **Implement** in all five layers.

**Proof:** `ai-chat` usage spec in five layers; `aiChatChunk` unchanged.

### Task 8: Changes row under a turn, and docs

Spec §2.2 and §2.3. Depends on Task 6.

**Developer outcome.**
- Before: the turn's Diffs are scattered through it, and nothing says what the turn changed.
- After: under each turn that changed files, "3 files changed +12 −3 · Review". Review opens Change Review over `turnChanges`, or over the host's `files`.

**Files:**

- **Modify:**
  - each layer's `ai-chat`: `ChatConversation` `changes` (`false`, `true`, or `{ files?, onKeep?, onUndo?, onReview? }`). The default is on when a turn has diff steps. `onReview` lets a host open the review in its own panel; without it, the review opens in place under the turn.
  - `apps/docs/content/docs/guides/coding-agents.mdx`.
  - `apps/docs/content/docs/guides/durable-runs.mdx`: one paragraph on `data-*` progress parts from Workflow steps through `data` renderers (spec §2.3).

Steps:

- [ ] **Failing tests first:**
  - a recorded harness turn with `edit`, `write` and `apply_patch` shows one row with the right counts;
  - Review opens Change Review, and Escape closes it and returns focus to Review;
  - `changes={false}` shows nothing;
  - host `files` win;
  - a turn still streaming shows the row only once its last diff step settles, so nothing moves while it streams.
- [ ] **Implement** in all five layers.

**Proof:** the `ai-chat` changes spec in five layers, with the streaming UX checklist ("Compact completion", "No layout shift").

---

## Self-Review Notes

- Every kept item in spec §2 has tasks: timeline 2 to 4, review 5, 6 and 8, usage 1 and 7. The cut item (§2.3) is one docs paragraph in Task 8.
- Every perf budget in spec §5 names its task: `aiChatMount` and `aiChatScroll` in 3, `aiChatSwitch` and `aiChatFind` in 4, `conversationRestore` in 2, and the Change Review cases in 6.
- The review questions are decided (spec §8). Only the row split stays open, and Task 3 decides it by measurement.
