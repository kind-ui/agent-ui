# Agent UI Wave 8, long runs and review: design

Status: proposed 2026-12-14, for review in the plan PR. Nothing is built yet.

Plan: [`docs/superpowers/plans/2026-12-14-agent-ui-wave-8-long-runs-review.md`](../plans/2026-12-14-agent-ui-wave-8-long-runs-review.md).

Builds on the AI SDK phase (`2026-12-05-agent-ui-ai-sdk-native.md`) and the readiness defaults. The AI SDK stays the runtime (its D1): this wave adds no store, protocol or queue.

## 0. Verified claims

Checked on 2026-12-14 against `main` (`8a6e9e6c`), the installed docs of `@ui-sdk/react@0.1.0-beta.25` (`docs/core.md`), `ai@7.1.1`, `@ai-sdk/workflow@2.0.123` and `@ai-sdk/gateway@4.0.163` (read with `npm pack`), [ai-sdk.dev](https://ai-sdk.dev/llms.txt) and [workflow-sdk.dev](https://workflow-sdk.dev/llms.txt). Reference apps and kits were read from shallow clones and public docs. Their names and line citations are kept in private session notes, so this table says only what they do.

### What we ship today

| Claim | Verdict | Source |
| --- | --- | --- |
| Conversation can virtualize, follow and jump. | Confirmed | `core/conversation/conversation.ts:62-76,296-306`: `virtualize`, `estimateRowHeight` and `rowKey` over UI SDK `createVirtualizer`; `createStickToBottom`; `prepend`; `controller.scrollToIndex`. |
| `ChatConversation` virtualizes. | **No** | `react/ai-chat.tsx:287-288` leaves out `virtualize` ("Every message renders"). The same is true in every layer. |
| Conversation keeps the focused row rendered. | **No** | `createVirtualizer` gets no `keep` (`conversation.ts:302-306`), so a focused row scrolled out of view unmounts and focus drops to the page. |
| A thread switch restores the reader's place. | **No** | Nothing saves a position. Conversation's stick starts following (no `initial: false`). |
| Find reaches unrendered rows. | Confirmed, not composed | Conversation Search searches message text, not the DOM, and scrolls through the controller (`components/conversation-search.mdx:8,37,89`). `ChatConversation` doesn't compose it. |
| The browser's own find can reach virtualized rows. | Too costly here | UI SDK's `findable` does it, but it rebuilds every stand-in when the count changes (AGENTS.md "Terminal"), and a streaming row's text changes on every chunk. |
| Diff reviews several files. | Confirmed | `core/diff/diff.ts:39-80`: `files`, Keep and Undo per file and per change, Keep all, and Undo all with a confirmation; K and U on a focused row; a 2,000-row cap per file. |
| A turn's edits reach one review. | **No** | Each `diffTool` call is its own Diff (`adapters/ai-sdk/renderers.ts:310-322`). `fileChange` carries only `{ event, path }`. |
| Usage reaches Context Meter. | Partly | `ChatComposer` shows Context Meter with `contextSize` (`react/ai-chat.tsx:791-830`). `view.usage` reads the newest answer's `metadata.usage ?? totalUsage` (`adapters/ai-sdk/chat.ts:985-996`). |
| The context reading is right. | **No** | `totalUsage` sums every step's input, so a multi-step turn overstates how full the window is. The coding-agents guide sends only `totalUsage` (`guides/coding-agents.mdx:157`), while the chat guide sends per-step `usage` (`guides/ai-sdk-chat.mdx:80`). |
| A turn's usage survives an approval. | **No** | A continuation streams into the same message, and the client deep-merges metadata (`ai` `mergeObjects`: objects merge, other values replace), so the second stream's `totalUsage` replaces the first. |
| Run summaries carry usage. | Confirmed, not shown | `summarizeTurn` sets `usage` (`adapters/ai-sdk/summary.ts:124-125`); no layer draws it. |
| Context Meter takes a cost. | Confirmed | `core/context-meter/context-meter.ts:66-69`: `cost` and `currency`. |

### The AI SDK and Workflow SDK

| Claim | Verdict | Source |
| --- | --- | --- |
| The UI stream carries usage. | **No** | `UIMessageChunk` `finish` has only `finishReason` and `messageMetadata` (`ai` `index-*.d.ts:2827-2840`). Usage reaches the client only through the route's `messageMetadata` ([message metadata](https://ai-sdk.dev/docs/ai-sdk-ui/message-metadata)). |
| `messageMetadata` sees every step. | Confirmed | `toUIMessageStream` calls it for every part and sends a `message-metadata` chunk for any value outside `start` and `finish` (`ai` `index.js:4142,4169-4172`). `finish-step` has `usage` (the step's) and `providerMetadata`; `finish` has `totalUsage`. |
| Usage has cache and reasoning detail. | Confirmed | `LanguageModelUsage`: `inputTokens`, `inputTokenDetails.{noCacheTokens,cacheReadTokens,cacheWriteTokens}`, `outputTokens`, `outputTokenDetails.{textTokens,reasoningTokens}`, `totalTokens`, `raw`. |
| The stream carries cost. | **No** | AI Gateway puts only `providerMetadata.gateway.generationId` in the stream. Cost comes from `gateway.getGenerationInfo({ id })` afterwards, server side ([AI Gateway](https://ai-sdk.dev/providers/ai-sdk-providers/ai-gateway)). |
| Prices can be read, not hardcoded. | Confirmed, server side | `gateway.getAvailableModels()` gives each model's `pricing.{input,output,cachedInputTokens,cacheCreationInputTokens}` in USD per token as strings (`@ai-sdk/gateway` `index.d.ts:240-290`). There's no context window in it. |
| A durable agent streams like any agent. | Confirmed | A `WorkflowAgent` writes `ModelCallStreamPart`s that `createModelCallToUIChunkTransform()` turns into the normal UI message stream ([WorkflowAgent](https://workflow-sdk.dev/llms.txt), "WorkflowAgent from AI SDK v7"). |
| Workflow retries are visible to the UI. | **No, by design** | A retried model step writes `reset-step`, and its parts carry `attemptId`/`writeId`, so the transform keeps one execution's parts only (`@ai-sdk/workflow` `index.d.ts:1-65`). Steps retry 3 times by default ([errors and retries](https://workflow-sdk.dev/llms.txt)). |
| Durable approvals and resume need new UI. | **No** | Approvals are AI SDK approval parts (`needsApproval`, the Human-in-the-Loop guide). Resume is `WorkflowChatTransport`, which Connection Status already follows (#256, `guides/durable-runs.mdx`). |
| Step progress has a stream shape. | Host-defined | Steps write `data-*` chunks through `getWritable()` ("Streaming Updates from Tools"), which our `data` renderers already draw. |

### How shipping apps and kits do it

| Behaviour | What they do | Source |
| --- | --- | --- |
| Timeline virtualization | An open-source coding-agent app virtualizes every timeline with a list library (estimated row 90px, keeps the end pinned, keeps visible content in place). A chat kit ships none: its guide composes TanStack Virtual with rows per user message, per assistant **part** and per turn end ("rows, not messages"), and uses `content-visibility: auto` by default. | Ref A, Ref B (private notes) |
| Position restore | The app saves `{ rowId, offsetWithinRow, scrollOffset, atEnd }` per thread in memory, and settles the restore over up to 60 frames. The kit scrolls to the bottom on a thread switch. | Ref A, Ref B |
| Find in thread | `mod+f` opens a find bar. Matches come from the thread's data, not the DOM, so unrendered rows count. Enter and Shift+Enter step through them, and highlights are painted separately. | Ref A |
| Changeset review | A review pane with stage, unstage and revert for the entire diff, per file and per hunk (Ref C). Keep and Undo per change, plus Keep All and Undo All for a run (Ref D). Next Change and Previous Change across files, Keep file (N changes), and a changes bar with Review (Ref E). The open-source app's diff panel has a file tree, turn, changes and uncommitted scopes, git as the source and a worker pool. | Ref A, C, D, E |
| Usage and cost | The app shows "Context: N% used" and "N of M tokens" from a model catalog. Cost is on a separate usage page, priced from a public rate table with user overrides, provider-reported cost first, else "unpriced". Thread rows show only "Usage limit reached". The kit reads `metadata.usage` for token counts and shows no cost. | Ref A, Ref B |
| Perf measurement | Playwright benchmarks for thread switches, streaming CPU, renders, DOM size and memory, run A/B alternating on one machine with noise floors. | Ref A |

## 1. Principle

Long agent runs and their review are where people spend the most time, and where a naive chat UI breaks first: hundreds of messages, tall tool output, thread switching, finding something said an hour ago, and reviewing what changed. Each item below either composes what's already built (Conversation, Conversation Search, Diff, File Tree, Context Meter) into the `ai-chat` defaults, or fixes how AI SDK data reaches them. Nothing duplicates the AI SDK or UI SDK.

## 2. Items

### 2.1 Run timeline (kept)

**Problem.** `ChatConversation` renders every message. At about 1,000 messages a thread mounts every Markdown block, Tool, Diff and Terminal at once. Switching threads always lands at the bottom. Finding an earlier message means scrolling.

**Developer outcome.**

- Before (plain `useChat`, or our 0.10 `ChatConversation`): the host renders every message, or builds a virtualizer, scroll memory and search itself.
- After: `<ChatConversation chat={chat} />` virtualizes, keeps the reader's place per chat across switches, and opens find on `mod+f`. Each one can be turned off.

**API sketch.**

```tsx
<ChatConversation
  chat={chat}
  virtualize               // default true; false renders every message
  positionKey={chat.id}    // default chat.id; false never restores
  search                   // default true: Conversation Search on mod+f; false or { shortcut, label }
/>

// Core, any layer
const controller = createConversationController();
controller.position();               // { key, offset, atEnd } | undefined: the first row in view
controller.restore(position);        // scrolls to it; follows again if atEnd
```

**Decisions.**

- **D1. UI SDK's virtualizer, not a new one.** `createVirtualizer` already measures rows of any height, keeps a row rendered (`keep`), jumps (`scrollToIndex`), loads more and runs in all five layers. TanStack Virtual (`@tanstack/virtual-core` 3.21) would be a second virtualizer, and spec §2 makes scroll behaviour UI SDK's. Rejected.
- **D2. Rows are view messages.** Turn grouping (on by default) already folds a turn's work into one Step Group row, so a folded turn is short, and an open one is measured. A turn whose open group is very tall is a known gap (the kit's "rows, not messages"); splitting a turn into work and answer rows stays an open measurement: the plan's Task 3 records the tallest open turn's cost against `aiChatMount` and `aiChatScroll` and splits only if it fails them.
- **D3. Conversation keeps what must stay rendered:** the row holding focus, the current search match and the streaming last row (`keep`).
- **D4. Position is `{ key, offset, atEnd }` per chat, in memory.** It's saved when the chat changes and on unmount, and restored before paint. `atEnd` restores following. Otherwise `createStickToBottom({ initial: false })` keeps the reader where they were. Restoring `offset` within a tall answer writes `scrollTop`, under a new, narrow spec §2 exception row (D14). A UI SDK `scrollToIndex(index, { offset })` is a follow-up ask, not a blocker.
- **D14. Spec §2 exception: "Conversation position restore".** The conversation's `api.restore` may set the viewport's `scrollTop` once, only to bring back a saved `{ key, offset }` within a row, and only when the conversation's `positionKey` changes (a thread switch) or it mounts with a saved position. Nothing else in the conversation writes the scroll position. The row lands in `scripts/ui-sdk-exceptions.json` for `core/conversation/conversation.ts`. Once UI SDK takes an offset in `scrollToIndex`, the row goes.
- **D5. Find is Conversation Search, not the browser's.** `findable` is off, since it costs O(rows) per streamed chunk. Search text is each message's text from the view (`messageText`), which is empty while streaming, so the streaming row isn't searched until it settles.

### 2.2 Changeset review (kept)

**Problem.** A coding turn that edits six files shows six separate Diffs, one per tool call, scattered through the turn. Nothing lists the turn's files, counts its lines, or moves file to file. Keep all and Undo all exist only inside one Diff.

**Developer outcome.**

- Before: the host collects edit calls, merges them per file and builds a file list, a diff pane and keyboard navigation.
- After: under each turn that changed files, "3 files changed +12 −3 · Review". Review opens a Change Review with the file list, each file's Diff, the stats, Keep all, Undo all and keys. `onKeep` and `onUndo` are the host's, as on Diff today.

**API sketch.**

```tsx
// Composition
<ChatConversation chat={chat} {...harnessTools()} changes={{ onKeep, onUndo }} />

// The component, any source (a turn, git, a PR)
<ChangeReview files={files} selected={path} onSelectedChange={…} onKeep={…} onUndo={…} />

// Adapter, framework-free
turnChanges(message): DiffFile[]   // every diff step's files in the turn, merged by path
```

**Decisions.**

- **D6. One new primitive, `changeReviewPrimitive` (`kind-change-review`).** It composes File Tree (rows with `+N −M` counts and a status badge, which it already draws) and Diff (`files`, decisions, Keep all, Undo all). It owns only the selected file, the summary and the keys. It isn't a Diff option: the file list, selection and keys are a layout Diff shouldn't carry.
- **D7. Keys.** In the file list, the arrows, typeahead and Enter come from the Tree. In the diff, `]` and `[` move to the next and previous file, and K and U act on the focused change, as Diff's do today. `n` and `p` stay unbound; moving change to change is Tab and the Diff's own row keys.
- **D8. A turn's files come from its diff steps.** `turnChanges` collects `diffFiles` of every step a `diffTool` renders, in order. A path edited more than once becomes one file whose changes are each call's hunks. `edit` snippets have no line numbers, so those hunks show without them (`DiffFile.lineNumbers: false`, new). A host with git passes `files` itself, which wins. `fileChange` rows (path only) are listed with no diff.
- **D9. Not virtualized.** Diff's 2,000-row cap per file stays, and only the selected file's Diff is mounted. A worker pool for highlighting is out of scope until a budget fails.

### 2.3 Workflow SDK run view (cut)

Everything it named reaches the UI already, or is hidden by design:

- A `WorkflowAgent`'s stream is the ordinary UI message stream, so Step, Step Group, Tool and the run summary draw it today.
- Retries are deduplicated before the UI (`reset-step`, `attemptId`), on purpose.
- A durable approval is an AI SDK approval part, which Confirmation draws.
- Resume is `WorkflowChatTransport`, which Connection Status follows (#256).
- Step progress is host-defined `data-*` parts, which `data` renderers draw.

A run dashboard is the Workflow SDK's own operator UI, which the earlier phase already ruled out. Defining a progress part ourselves would invent a protocol. The durable-runs guide gains one paragraph on progress parts (plan Task 8); nothing else.

### 2.4 Usage and cost (kept, narrowed)

**Problem.** Context Meter reads `usage ?? totalUsage`, so a host following the coding-agents guide sees an overfull window, and a turn continued after an approval loses its first stream's usage. Cost never reaches the meter. Run summaries compute usage that nothing draws.

**Developer outcome.**

- Before: the host writes `messageMetadata` by hand (our two guides disagree), and computes cost, thread totals and context fill itself.
- After: the route adds one line, `messageMetadata: usageMetadata({ prices })`. `ChatComposer`'s Context Meter shows the right fill, plus the thread's tokens and cost in its details. `useChatThreads` rows carry each thread's totals for hosts. `ChatConversation usage` adds "12.3k tokens · $0.04" to each answer's meta: off by default, on when `harnessTools()` is passed (D15). With Model Control in the composer, the window comes from its chosen model and context window (D12).

"No host code" isn't possible: the UI stream carries no usage, so the route must send it. One helper call is the least.

**API sketch.**

```ts
// Route (server), `@kind-ui/agent-ui/adapters/ai-sdk/usage`, imports `ai` types only
import { pricesFromGateway, usageMetadata } from "@kind-ui/agent-ui/adapters/ai-sdk/usage";
const prices = pricesFromGateway((await gateway.getAvailableModels()).models); // optional
return result.toUIMessageStreamResponse({ messageMetadata: usageMetadata({ prices, model }) });

// Metadata it writes, deep-merged by the AI SDK client:
// start       → { createdAt, model }
// finish-step → { usage: <this step>, runs: { [runId]: { usage: <run so far>, cost? } } }
// finish      → { finishedAt }

// Client: read by the chat view; nothing to pass
view.usage(chat)   // { context: TokenUsage; thread: TokenUsage; cost?: number; currency: "USD" }
```

**Decisions.**

- **D10. Context fill is the last step's usage,** input plus output. That's what the next call sends. Thread and turn totals sum `runs`, which survive a continuation because the client deep-merges objects by key. A message without `runs` falls back to `totalUsage`, so 0.10 routes keep working.
- **D11. Cost is the host's.** We ship no price table, since prices go stale. `usageMetadata` prices tokens from the host's `prices` (per-token, the gateway's shape), splitting cached reads and writes when their prices exist, or uses `cost` the host's own `price(part)` returns. Without either there's no cost, and the meter shows tokens only.
- **D12. The context window comes from Model Control when it's present.** Neither the AI SDK nor the gateway's model list gives it. When `ChatComposer` holds a Model Control, Context Meter's size is the chosen context window, else the chosen model's default window (`ModelOption.contextWindows`). Without Model Control, the host passes `contextSize` as today. An explicit `contextSize` wins.
- **D13. No cost in Thread List rows.** No shipping app shows it there; the open-source app shows only usage-limit states. `useChatThreads` rows gain `usage` and `cost` for hosts that want them.
- **D15. Per-answer usage is off by default.** No shipping chat shows per-answer tokens inline. `harnessTools()` turns it on, as it turns `branches` off, since coding agents run long, costly turns. `usage={false}` or `true` overrides it.

## 3. Reused and new

| Item | Reused | New |
| --- | --- | --- |
| Run timeline | Conversation (`virtualize`, `rowKey`, stick, jump, `prepend`, controller), Conversation Search, `messageText`, UI SDK `createVirtualizer` (`keep`) and `createStickToBottom` (`initial`) | Controller `position()`/`restore()`; `keep`; `ChatConversation` `virtualize`, `positionKey`, `search`; estimate per row kind |
| Changeset review | Diff, File Tree, `diffFiles`, `harnessTools()` presets | `changeReviewPrimitive` and its five render files; `turnChanges`; `DiffFile.lineNumbers`; `ChatConversation` `changes` |
| Usage and cost | Context Meter `cost`/`usage`, `usageOf`, `summarizeTurn` | `adapters/ai-sdk/usage` (`usageMetadata`, `pricesFromGateway`); `view.usage` shape; `usage` on thread rows; `ChatConversation` `usage` |

## 4. Bundle budget

Measured with `npm run check:size` (gzip, minified, dependencies bundled). Each task records the number before and after in its PR, and raises `size-budget.json` by no more than its line here.

| Entry | Budget |
| --- | --- |
| `./core` | +6 KB in total for the wave (Conversation position and `keep` ≤ 1 KB; Change Review the rest) |
| `imports.conversationPrimitive` (new line) | Today's size + 1 KB |
| `imports.changeReviewPrimitive` (new line) | ≤ `fileTreePrimitive` and `diffPrimitive` bundled together + 3 KB |
| `./adapters/ai-sdk` | +1.5 KB (`turnChanges`, `view.usage`) |
| `./adapters/ai-sdk/usage` (new, server only) | ≤ 1 KB |
| `./adapters/ai-sdk/threads` | +0.3 KB |

## 5. Perf budgets

All gated budgets are counts in `tests/browser/wave-1/budgets.spec.ts`, as today: DOM writes (MutationObserver), React renders (DevTools hook) and Vue updates, parts UI SDK re-reads on web, and layout reads. Each layer has its numbers in `tests/browser/budgets/<layer>.ts`. A case runs at two sizes and must be flat between them.

| Case | Sizes | Budget |
| --- | --- | --- |
| `aiChatMount` | 50 and 1,000 messages (`grouped-history`) | Rows rendered ≤ rows in view + 2 × overscan + kept rows, the same at both sizes. Conversation DOM nodes at 1,000 within 10% of 50. |
| `aiChatChunk` (existing) | 10 and 1,000 (was 500) | Today's numbers, unchanged |
| `aiChatScroll` | 1,000 | One wheel step past 10 rows: layout reads ≤ the virtualizer's own, no React render of rows still in view |
| `conversationRestore` | 50 and 1,000 rows (Conversation alone) | `restore()` renders ≤ rows in view + constant; the row within 1px |
| `aiChatSwitch` | 50 and 1,000 | Thread switch with restore: renders ≤ rows in view + constant; the restored first row within 1px of where it was; ≤ 2 frames, counted by `requestAnimationFrame` |
| `aiChatFind` | 1,000 and 5,000 | A typed character: flat between sizes (as `conversationSearchType`) |
| `changeReviewSelect` | 5 and 50 files | Selecting a file renders only that file's Diff parts and two tree rows |
| `changeReviewKeepAll` | 5 and 50 files | Renders ≤ one per file plus the summary |

**Reported, not gated:** long animation frames (`PerformanceObserver` with `long-animation-frame`) while 500 chunks stream into a 1,000-message chat, in Chromium, counted and attached to the PR. They aren't gated because timing varies on CI machines. The target is none over 50 ms.

## 6. Tests

- **Unit (`node --test`):** `usageMetadata` against recorded `TextStreamPart` sequences (one step, three steps, a continuation after an approval, cached tokens, no prices); `pricesFromGateway`; `view.usage` (`runs` summed, `totalUsage` fallback, last-step context); `turnChanges` (merge by path, order, `edit` without line numbers, git `files` win, `fileChange` path only); position math (first row in view, offset, `atEnd`).
- **Browser, five layers (React, Web, Vue, Svelte, Solid):**
  - virtualized `ai-chat` streams and follows;
  - a focused row stays focused after it scrolls away;
  - switch A → B → A restores mid-row and at the end;
  - `mod+f` finds a message 900 rows up and scrolls to it;
  - Change Review keys, Keep all and Undo all;
  - the "N files changed" row opens it;
  - Context Meter shows fill, thread tokens and cost from a recorded stream.
- **Parity and hydration:** Change Review joins `parity.ts` and `hydration.spec.ts`; `ai-chat` hydration with `virtualize` (server markup seeds the first rows, as Terminal does).
- **Agent conformance:** Change Review's `select`, `next`, `keep` and `undo`, and Conversation Search inside `ai-chat`, through `expectSameAsPerson`.
- **ARIA:** `checkPattern` on Change Review (its tree and the Diff's region).

## 7. Cut

| Candidate | Why |
| --- | --- |
| Workflow SDK run view | §2.3: the stream, approvals, resume and progress parts already reach existing components; retries are hidden by design. |
| TanStack Virtual | D1: UI SDK's virtualizer covers it in five layers; a second one breaks spec §2. |
| A minimap | Conversation Search already marks matches beside the scrollbar. No reader need beyond that. |
| Browser find for virtualized rows (`findable`) | D5: O(rows) per streamed chunk. Conversation Search takes `mod+f`. |
| Diff worker pool and virtualized diffs | D9: the 2,000-row cap and one mounted file bound the cost; a worker would need a spec §2 row. Revisit if `changeReviewSelect` fails. |
| A bundled price table | D11: stale on day one; the gateway's model list gives the host current prices. |
| Cost in Thread List rows | D13. |
| Git scopes (turn, changes, uncommitted) | Git is the host's. Change Review takes any `files`, so a host renders each scope by passing its files. |

## 8. Decisions on the review questions

Decided by the coordinator on 2026-12-14, under the user's autonomy grant:

1. **Restoring within a row:** a narrow spec §2 exception row (D14). Asking UI SDK for `scrollToIndex(index, { offset })` is a follow-up, not a blocker.
2. **Rows for very tall turns:** an open measurement in Task 3, decided by measured cost (D2).
3. **Change Review keys:** `]` and `[` for the next and previous file; `n` and `p` stay unbound (D7).
4. **Per-answer usage:** off by default; `harnessTools()` turns it on (D15).
5. **Context window:** from Model Control's chosen model and context window when Model Control is present (D12).

## 9. Quality bar

- **Behaviour:** a dropped frame or a lost scroll position is a bug. Find reaches every message. Review moves file to file without a pointer.
- **Tests:** count budgets at two sizes, five layers, parity, hydration and agent conformance.
- **API:** bring your own chat; every default has one off switch named after it; capability follows the handlers the host passes (`onKeep`, `onUndo`, `prices`).
