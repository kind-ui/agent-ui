# Agent UI run runtime: design

Status: **superseded** on 2026-12-05 by [`2026-12-05-agent-ui-ai-sdk-native.md`](2026-12-05-agent-ui-ai-sdk-native.md). The AI SDK now ships the queue, steering and coding-agent harnesses this design planned to build. Kept for history; don't implement it.

Plan: [`docs/superpowers/plans/2026-12-04-agent-ui-run-runtime.md`](../plans/2026-12-04-agent-ui-run-runtime.md).

Roadmap position: phase 1 of 5. The later phases are the run timeline engine, review surfaces, the composer engine and the agent workspace template (§9).

## 0. Verified assumptions

Every claim this design rests on was checked on 2026-12-04 against primary sources: the AI SDK's published packages and docs, the Agent Client Protocol (ACP) docs and npm metadata, and the Svelte docs. Corrections are in bold.

| Claim | Verdict | What's true |
| --- | --- | --- |
| The AI SDK chat has no branch or tree notion. | Confirmed | Messages are one flat array in `ChatState` (`messages`, `pushMessage`, `popMessage`, `replaceMessage`, `snapshot`; `ai@7.0.173` `dist/index.d.ts`). No type or doc mentions branches. A branch UI has to keep the tree itself and write the chosen path back. |
| Every AI SDK chat can have its messages replaced. | Confirmed | `AbstractChat` has `set messages` (Svelte's and Angular's `Chat`, and ours in Solid and Web). React's `useChat()` returns `setMessages`. **Vue's `useChat()` returns `messages` as a writable `ShallowRef`, with no `setMessages`** (`@ai-sdk/vue@4.0.173`). |
| `sendMessage({ messageId })` edits a message as a new branch. | **Wrong** | **It requires a user message, truncates everything after it, and replaces that message under the same id.** An edit that keeps the old branch must write the path up to the parent first and send a message with a new id. |
| `regenerate({ messageId })` drops the tail. | Confirmed | It slices before an assistant message or after a user message, then sends with trigger `"regenerate-message"`. The docs example still says `"regenerate-assistant-message"`; the code wins. |
| The AI SDK can resume a stream after a reload. | Confirmed | `useChat({ resume: true })` and `chat.resumeStream()` call the transport's `reconnectToStream({ chatId })`, which `DefaultChatTransport` sends as `GET /api/chat/[id]/stream`; the server answers 204 when nothing is running ([resume streams](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-resume-streams.md)). The server keeps the stream with the `resumable-stream` package. |
| `stop()` works with resumable streams. | **Wrong** | **With resume on, `stop()` is a disconnect and generation goes on. The host needs its own stop endpoint** that saves the partial message and cancels the producer ([abort breaks resumable streams](https://ai-sdk.dev/docs/troubleshooting/abort-breaks-resumable-streams.md)). |
| The client learns why a turn ended. | Confirmed | `onFinish` gets `{ message, messages, isAbort, isDisconnect, isError, finishReason? }` (`ai@7.0.173`). |
| AI SDK persistence is server-side. | Confirmed | The host passes `id` and the stored `messages`, and saves on the server in `toUIMessageStream({ onEnd })` with `consumeStream()` so a closed tab still saves ([persistence](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-message-persistence.md)). **The server stores only the path it was sent, so branches off that path are the client's to keep.** |
| `createdAt` is a message field. | **Wrong** | **It's host-defined metadata**, written by `messageMetadata` on the `start` part ([message metadata](https://ai-sdk.dev/docs/ai-sdk-ui/message-metadata.md)). |
| Durable runs ship in the AI SDK. | Confirmed, with a version gap | `WorkflowAgent` and `WorkflowChatTransport` (from `@ai-sdk/workflow/client`) reconnect with `GET {api}/{runId}/stream` using an `x-workflow-run-id` header ([workflow agent](https://ai-sdk.dev/docs/agents/workflow-agent.md)). **`@ai-sdk/workflow@2.0.123` needs `ai@7.1.1`, above our `7.0.173` pin**, so it waits for a pin upgrade (§9). |
| ACP runs in a browser. | **Partly wrong** | **The spec defines only JSON-RPC over stdio** ([transports](https://agentclientprotocol.com/protocol/v1/transports.md)); WebSocket and HTTP are a draft RFD. The TypeScript SDK `@agentclientprotocol/sdk@2.12.1` (Apache-2.0) has experimental WebSocket and HTTP clients. A browser needs a bridge process that spawns the agent. |
| ACP has a stable v1. | Confirmed | v1 is the baseline. v2 is a "Preview, not frozen" ([v2 migration](https://agentclientprotocol.com/protocol/v2/migration.md)). This phase targets v1. |
| ACP sessions can be reloaded and forked. | Partly | `session/load` (capability `loadSession`) replays the whole history as `session/update` notifications, then answers; `session/resume` reconnects without a replay ([session setup](https://agentclientprotocol.com/protocol/v1/session-setup.md)). **`session/fork` is a draft RFD only**, so ACP threads have no branches in this phase. |
| ACP permission requests map onto Confirmation. | Confirmed | `session/request_permission` offers options of kind `allow_once`, `allow_always`, `reject_once` and `reject_always`, and the client answers `{ outcome: "selected", optionId }` or `{ outcome: "cancelled" }`. **The agent owns remembered decisions and states their scope in the option's `name`** ([tool calls](https://agentclientprotocol.com/protocol/v1/tool-calls.md)). |
| ACP tool calls carry diffs and terminal output. | Confirmed | Tool kinds are `read`, `edit`, `delete`, `move`, `search`, `execute`, `think`, `fetch`, `switch_mode` and `other`; statuses `pending`, `in_progress`, `completed` and `failed`; content is a content block, `diff` (`path`, `oldText`, `newText`) or `terminal` (a `terminalId`). |
| An ACP turn says how it ended. | Confirmed | `session/prompt` answers with `stopReason`: `end_turn`, `max_tokens`, `max_turn_requests`, `refusal` or `cancelled`. `session/cancel` is a notification, and the client must answer pending permission requests with `cancelled` ([prompt turn](https://agentclientprotocol.com/protocol/v1/prompt-turn.md)). |
| The leading client runtime for chat UI is React-only. | **Out of date** | **Its runtime moved into a framework-free core package in 2026. It has an early Vue package on npm (0.0.x, first published 2026-10) and Svelte and Solid ports in its repository that aren't published.** None targets Web Components, and none ships components for work an agent does (runs, approvals, terminal output, diffs) across frameworks. The gap is narrower than "React-only": it's one runtime with the same working-agent components in all five layers. |
| Every target framework can read an external store without a library. | Confirmed | React has `useSyncExternalStore`, Vue a `shallowRef` set from a subscription, Svelte 5 `createSubscriber` from `svelte/reactivity` ([docs](https://svelte.dev/docs/svelte/svelte-reactivity)), Solid a signal set from a subscription, and Web Components call `subscribe` directly. |

**What reference products do** (studied privately; behavior described neutrally):

- **A tree kept on the client, a path sent to the backend.** Edit and regenerate add a sibling under the same parent. Switching a branch writes the chosen path back to a linear backend. Switching while a run streams is refused.
- **Capabilities follow handlers.** A host that gives no edit handler gets no Edit button, rather than a button that fails.
- **Runs are first-class.** A run has a status beyond "streaming": queued, running, waiting on a person, completed, failed, cancelled. A pending approval stays visible even when its run's work is folded.
- **Edit-and-resend in agent apps is rewind.** Rewinding to a user message drops the turns after it and puts its text back in the composer, rather than editing in place. Only queued messages edit in place.
- **Reconnect is a snapshot plus ordered events.** A client resumes after the last event it saw and drops anything it has already applied.

## 1. What and why

Agent UI ships the parts of an agent product: Conversation, Message, Tool, Confirmation, Terminal, Diff, Step Group, Queue, Composer, Thread List and more. Its first runtime phase, the AI SDK bindings, wired one AI SDK chat into Conversation and Composer. Everything above one linear chat is still the host's:

- **Branches.** Message has `branchIndex`, `branchCount` and `onBranchChange`, but nothing keeps the branches. AI SDK chats are linear, and edit replaces in place (§0).
- **Threads.** Thread List draws threads and their run status (`"running"`, `"awaiting-approval"`, …), but nothing switches the chat, keeps a run going in a thread the person left, or feeds that status back.
- **Runs.** An agent that works runs for minutes. The person needs one answer to "what is it doing, for how long, and does it need me", across threads. Today each host derives it from `status` and the message parts.
- **Queue and steering.** Composer and Queue have the UI for sending while a run is in flight, but no state behind it.
- **Persistence and resume.** A reload loses branches, the queue and the running stream unless the host wires each one.

This phase adds the **run runtime**: a framework-free store of threads, a message tree per thread, and run state, driven by a backend adapter. Every render layer reads it the same way. React, Vue, Svelte, Solid and Web Components get the same behavior from one core, over the same working-agent components (runs, approvals, Terminal, Diff, Queue). That pairing is the gap (§0).

It is still not an agent runtime. Agent UI doesn't call a model, own a protocol, run a server or store data. The runtime holds what the screen shows and turns a person's actions into backend calls.

## 2. What exists

- **`adapters/ai-sdk/`** (spec `2026-12-03-agent-ui-ai-sdk-bindings.md`): `ChatLike`, `createChatView` (`read`, `actions`, `setOptions`), the approval mapping with `createApprovalRules` and `toolApprovalWithRules`, typed tool renderers and the Terminal and Diff presets. It imports only `ai` types and `types`.
- **`ai-chat` per layer:** `ChatConversation`, `ChatComposer` and `ChatMessageParts` (React, Vue, Svelte, Solid) and `createChat`/`bindChat` (Web), each over one chat. One view per chat, kept in a `WeakMap` keyed by `chat.sendMessage`.
- **Neutral types** (`types/`): `Message` (with `delivery`, `retry`, `createdAt`), `Part`, `Step`, `ToolCall`, `Approval`, `Thread` (with `status`, `waitingSince`, `summary`, `unread`), `QueueItem`, `StepGroupItem`.
- **Components that already take what a runtime would give:**

| Component | Options the runtime fills |
| --- | --- |
| Message | `status`, `branchIndex`, `branchCount`, `onBranchChange`, `onEdit`, `onRegenerate`, `onRetry`, `onContinue`, `delivery`, `onWithdraw`, `onResend`, `retry`, `createdAt`, `durationSeconds` |
| Conversation | `status` (`ready`, `loading`, `error`), `onRetry`, `controller.prepend` |
| Composer | `onSubmit`, `onStop`, `running`, `onSteer`, `steerMode`, `draftKey` |
| Queue | `items`, `onReorder`, `onRemove`, `onSend`, `onEdit`, `sendDisabledReason` |
| Thread List, Thread Search | `threads`, `value`, `onSelect`, `onNew`, `onRename`, `onArchive`, `onUnarchive`, `onDelete`, `onLoadMore`, `status`, `groupBy: "status"` |
| Confirmation (through Tool, Terminal) | `approval`, `onApprove`, `onDeny`, `onAlwaysAllow` |
| Step Group | `items` (`StepGroupItem`: `id`, `status`, `kind`, `target`) |
| Status, indicators, Message | `lastActivityAt`, `stalledAfter` (`core/stalled.ts`) |
| Checkpoint | `onRestore` with scope `"conversation"`, `"code"` or `"both"` |

- **Layer rules** (`AGENTS.md`): `core` may import `types`, `@ui-sdk/core`, `motion` and the markdown libraries; `adapters/ai-sdk` only `types` and `ai` types, never `core`. The guard treats every `core/<dir>/` as a component that must export one primitive.
- **The main spec's non-goals** (`2026-11-14-agent-ui-design.md` §1) list "agent runtime, … store". D1 narrows that line.

## 3. Decisions

### D1. Scope: a client runtime, not an agent runtime

The main spec's non-goal becomes: *an LLM backend, agent runtime, agent bridge, model provider, transport, server, protocol, or storage*. A client-side store of what the screen shows (threads, a message tree, runs, a queue) is in scope, because every component above reads it. The runtime calls a backend through an adapter (D4) and persists through the host's adapters (D9); it never opens a connection or writes storage of its own.

### D2. Where it lives

| Path | Holds | Imports |
| --- | --- | --- |
| `types/runtime.ts` | the contracts: `ThreadBackend`, `BackendSnapshot`, `RunStatus`, `RunState`, `ThreadListAdapter`, `HistoryAdapter`, `AttachmentAdapter`, `StoredTree` | nothing |
| `core/runtime-store.ts` | `RuntimeStore<S>`: `get()` and `subscribe()` (D3) | `types` |
| `core/runtime-tree.ts` | `createMessageTree` (D5) | `types` |
| `core/runtime-run.ts` | `runState`, run derivation (D6) | `types` |
| `core/runtime.ts` | `createThreadRuntime` (D4–D11) | the three above, `@ui-sdk/core` (`createController`) |
| `core/runtime-idb.ts` | `createIndexedDBHistory` (D9) | `types`, `idb-keyval` |
| `adapters/ai-sdk/backend.ts` | `aiSdkBackend(chat, options)` (D12) | `types`, `ai` types |
| `adapters/acp/` | `acpBackend(connection, options)` (D13), new entry `@kind-ui/agent-ui/adapters/acp` | `types`, `@agentclientprotocol/sdk` types |
| `<layer>/runtime.*` | per-layer glue and three composition components (D14) | `@kind-ui/agent-ui/core`, the layer's own packages |

- Core files are flat, not a `core/runtime/` folder, since the guard reads a folder as a component.
- The contracts sit in `types/` because both `core` and the adapters implement them, and the adapters may not import `core`.
- `./core` exports `createThreadRuntime`, `createMessageTree` and the runtime types. `size-budget.json` gains an `imports` line for `createThreadRuntime`, so the runtime never pulls a component in.
- One new runtime dependency in `core`: `idb-keyval@6.3.0` (Apache-2.0), used only by `core/runtime-idb.ts`, the default IndexedDB history (D9), and tree-shaken away from hosts that don't import it. The main spec's `core` import list gains it. The ACP adapter takes the SDK as an optional peer, type-only, as the AI SDK adapter takes `ai`.

### D3. One store contract for every layer

```ts
interface RuntimeStore<S> {
  get(): S;
  subscribe(listener: () => void): () => void;
}
```

- **Snapshots are immutable.** Each change makes a new state object. Whatever didn't change keeps its object (a message, a thread, a run), so a row memoized by object renders only when its message changed. This is the property the 0.10 bindings already rely on, now for the whole state.
- **Listeners take no payload.** A listener reads `get()` again. Changes inside one microtask notify once.
- **Per layer:** React `useSyncExternalStore(subscribe, get, get)`; Vue a `shallowRef` set in the listener, unsubscribed in `onScopeDispose`; Svelte `createSubscriber` (Svelte 5.7+, pinned 5.59); Solid a signal set in the listener, cleaned up in `onCleanup`; Web the listener calls the binding's draw. Each is a few lines in the layer's `runtime` file.
- A store library was considered and rejected: each framework's own idiom is shorter than the adapter one would need.

### D4. The backend contract

A backend is one conversation with one agent: an AI SDK chat, an ACP session, or a host's own. The runtime holds one per open thread.

```ts
interface ThreadBackend<Native = unknown> {
  readonly capabilities: BackendCapabilities;
  /** What the backend has now: its linear history, mapped, and whether a turn is in flight. */
  snapshot(): BackendSnapshot<Native>;
  /** Maps a stored message, for history and off-path branches. */
  toMessage(native: Native): Message;
  /** Called by the backend on every change; the runtime reads `snapshot()` again. */
  subscribe(listener: () => void): () => void;
  /** Makes `path` the backend's history before the next send. Absent: no branches. */
  setHistory?(path: readonly Native[]): void;
  send(draft: RuntimeDraft): Promise<void>;
  regenerate?(): Promise<void>;
  /** Continues the last turn after an approval or a tool output, without a new message. */
  resumeTurn?(): Promise<void>;
  stop(): Promise<void>;
  /** Reattaches to a turn still running on the server. */
  reconnect?(): Promise<void>;
  respond(approvalId: string, decision: RuntimeDecision): Promise<void>;
  steer?(draft: RuntimeDraft): Promise<void>;
  dispose?(): void;
}

interface BackendSnapshot<Native> {
  messages: readonly { native: Native; message: Message }[];
  /**
   * The logical turn: `streaming` from a send until no request is in flight and none will follow on its own (an
   * automatic request after an approval answer counts as the same turn).
   */
  turn: "idle" | "submitted" | "streaming" | "error";
  error?: { message: string };
  /** How the last turn ended, when the backend knows. */
  ended?: "complete" | "cancelled" | "error" | "length" | "refusal";
  /** Only for backends that know their connection (D11). */
  connection?: "online" | "reconnecting" | "offline";
}

interface BackendCapabilities {
  branches: boolean;      // setHistory
  regenerate: boolean;
  steer: boolean;
  reconnect: boolean;
  attachments: readonly string[] | false; // accepted media types
}
```

- **`Native` is the backend's own message** (a `UIMessage`, an ACP turn). The tree keeps it beside the mapped `Message`, so a branch switch hands the backend its own messages back and persistence stores what the server needs.
- **Mapping stays in the adapter.** The AI SDK backend maps with today's `createChatView`; the runtime never sees `ai` types.
- **Capabilities gate the UI.** A missing method means its control isn't offered: no `setHistory`, no branch picker; no `regenerate`, no Regenerate. This follows the components' rule that an action shows only while it can run.
- **Notification.** A backend with its own change events (`createChat`'s `subscribe`, an ACP connection) calls listeners itself. One without them (React's and Vue's `useChat()` return, Angular's `Chat`) gets an `update()` from the layer, as `bindChat` takes today: the backend's `subscribe` then fires on `update()`.
- **Live sources.** React's `useChat()` returns a new object each render and Vue's returns refs, so a backend may hold a getter instead of the object: `aiSdkBackend(() => chat)`. The React layer keeps the newest return in a ref, and the Vue layer unwraps refs with `toValue`, as `ai-chat` does today. Framework unwrapping stays in the render layers.
- **Drafts.** `RuntimeDraft` is `{ text, attachments? }`, where each attachment is either `{ file: File }` or, once uploaded (D10), `{ url, mediaType, name }`. A backend sends uploaded ones by URL and never uploads a file twice.

### D5. The message tree

`createMessageTree()` keeps every message a thread has seen:

- **Nodes** are `{ id, parentId, native, message }`. Children keep insertion order. The root has `parentId: null`.
- **The path** is the chosen child at each level, from the root to `head`. Conversation renders the path.
- **Reconciling.** On each backend snapshot, the tree walks the backend's linear `messages` against the path. Equal ids update in place (keeping objects for unchanged messages). At the first id that differs, the backend's rest becomes a new branch under the shared parent, and the old rest stays as its sibling. Nothing the person saw is lost.
- **Same-id replacement.** An id alone can't tell streaming from an edit, so the rule is by role and run: assistant messages, and anything inside the run in flight, update in place. A user message that changes under the same id while no run is in flight (a host calling the backend's own edit, such as `sendMessage({ messageId })`) keeps its old version as a sibling with the id `<id>:<n>`. History changes should go through the runtime; this rule keeps the person's text when they don't.
- **Edit** (`edit(messageId, draft)`, user messages only): `setHistory(path to the parent)`, then `send(draft)` with a new id. The edit lands as a sibling of the original, and Message shows "2 of 2".
- **Regenerate** (`regenerate(messageId)`, assistant messages): `setHistory(path through its parent)`, then `regenerate()`. The new answer is a sibling.
- **Switch** (`switchBranch(messageId, index)`): picks a sibling, follows the last chosen child below it to a leaf, and calls `setHistory`. Refused while a run is in flight in the thread, since the streaming message would leave the screen.
- **Branch info** is a map `branches[messageId] = { index, count }` beside the path, so `Message` stays the neutral type. Message's `branchIndex`, `branchCount` and `onBranchChange` read it directly.
- **Without `setHistory`** (ACP in this phase) the tree is one path: Edit, Regenerate and the picker aren't offered.
- **Rewind** (`rewind(messageId)`): moves `head` to the parent of a user message, `setHistory`, and puts the message's text and files back in the composer. The dropped turns stay a branch. This is the conversation half of Checkpoint's restore (D14).
- **Export and import** use `StoredTree<Native> = { head: string | null; nodes: { id: string; parentId: string | null; native: Native }[] }`, parents before children. Import maps each `native` back through the backend's `toMessage`.

### D6. Runs

A **run** is one piece of work in a thread: from a send until the backend's logical turn is idle (D4) with nothing waiting on the person. An approval, the automatic request after it, and the continuation after Retry belong to the same run. A thread's queue is not part of a run: it's the thread's (D7).

```ts
type RunStatus = "running" | "awaiting-approval" | "complete" | "error" | "cancelled";

interface RunState {
  id: string;
  threadId: string;
  status: RunStatus;
  startedAt: string;       // ISO 8601, the runtime's clock at send
  endedAt?: string;
  lastActivityAt: string;  // the last backend change; feeds `core/stalled.ts`
  error?: { message: string };
  /** The run's steps in order, for Step Group and the thread row's summary. */
  steps: readonly StepGroupItem[];
  /** The run's assistant message ids, so a row can find its run. */
  messageIds: readonly string[];
}
```

Status derivation. Terminal states come first, so a stop or a failure is never hidden by a request it left behind:

| Condition | Status |
| --- | --- |
| the person pressed Stop in this run, or `ended` is `cancelled` | `cancelled` (open approvals in the run read `cancelled` too) |
| `turn` is `error`, or `ended` is `error` | `error` |
| a tool call in this run has an approval in `requested`, `submitting` or `submit-failed` | `awaiting-approval` |
| `turn` is `submitted` or `streaming` | `running` |
| `ended` is `length` | `complete`, and the last message offers Continue (`onContinue` → `resumeTurn`) |
| otherwise (`end_turn`, `refusal`, unknown) | `complete` |

- **Thread status.** A thread row's `Thread.status` is its current run's status, `cancelled` showing as `complete`, or `queued` when its queue holds drafts and no run is active. Thread List's inbox reads it without a mapping table.
- **Questions** (`awaiting-input`) wait for a later phase: neither backend in this phase reports an input request in a shape Question takes, and no neutral record for one exists yet (§9).
- **Elapsed time** is `startedAt`/`endedAt`. Message's `durationSeconds` is filled once the run ends; while it runs, components that tick (Step Group meta, Terminal) do so from `startedAt` themselves. The runtime never ticks.
- **Stalled.** `lastActivityAt` goes to Message, Status and the indicators, which already say "No update for 2 min" (`core/stalled.ts`).
- **Steps** are the run's tool, reasoning, task, plan, subagent and terminal steps as `StepGroupItem`s: `kind` from the step's kind (or the ACP tool kind), `target` from the call's title.
- **Runs keep going off screen.** Leaving a thread doesn't stop its run. The runtime keeps the backend while its run is active or waiting, and disposes it once the run ends and the thread isn't current.

### D7. Queue and steering

- **`send` settles on acceptance**: when the draft is queued or its request has started, not when the turn ends. Composer's pending lock is for the send itself; while the run goes on, Composer shows Stop from `running`, and the person can type and queue the next draft. (0.10's `ai-chat` kept the composer pending for the whole turn; under the runtime it doesn't.)
- **Composer's modes route explicitly.** `onSubmit` while idle sends; `onSteer` with `"queue"` queues; with `"steer"` it steers, or stops then sends when the backend can't steer.
- **Sending while a run is in flight** queues the draft in the thread (`queue: QueueItem[]` with each draft kept beside it). Composer's queue mode and the docked Queue read it; `onSend` (Send now), `onEdit` (back to the composer), `onRemove` and `onReorder` act on it.
- **When the run ends**, the first queued draft sends. A run that waits on an approval holds the queue until it's answered. A run that ends `error` or `cancelled` holds the queue until the person sends the next message: their send (or Send now on a queued item) goes first, then the queue drains after that run as usual (§10, default 3). Queue's `sendDisabledReason` says why while it holds ("Sends after you answer the request", "Sends after your next message").
- **Steer** calls `backend.steer` when the backend has it. Without it, Composer's steer mode is "Stop and send": stop the run, then send. The AI SDK has no stable steering (its steering part is experimental), so the AI SDK backend has none in this phase.
- **Delivery.** A queued draft shows in the conversation only through Queue, not as a Message with `delivery: "queued"`, so a message never moves from the queue into the transcript.

### D8. Approvals

- **AI SDK:** unchanged. The backend maps approvals with `createChatView` (rules, expiry, `alwaysScope`), and `respond` calls its `approve`, `deny` or `alwaysAllow`. A failed continuation after an approval retries through `resumeTurn`, as 0.10 does.
- **ACP:** a `session/request_permission` becomes the call's `Approval` (`state: "requested"`, `approvalId` the JSON-RPC request id). The request's options map onto Confirmation:

| ACP option kind | Confirmation |
| --- | --- |
| `allow_once` | Approve |
| `allow_always` | Always allow, with the option's `name` as the scope words |
| `reject_once` | Deny |
| `reject_always` | Always deny, with the option's `name` as the scope words (§10, default 2) |

  The outcome is `{ outcome: "selected", optionId }`. When the turn is cancelled, the backend answers every open request `{ outcome: "cancelled" }`, as the spec requires, and the approval reads `cancelled`. The agent owns remembered decisions, so `createApprovalRules` isn't used with ACP.
- **Always deny** is a Confirmation change: an `onAlwaysDeny` option beside `onAlwaysAllow`, shown only when set, recorded as `decision: { approved: false, always: true, scope }`, and read in the outcome as "Always denied … ". `approvalLabel` gains the wording; nothing else in Confirmation moves. Only the ACP backend offers it in this phase.
- **Run status.** An open approval makes the run `awaiting-approval`, with `waitingSince` set on its thread, so Thread List's "Needs you" group fills from the runtime.

### D9. Threads and persistence

```ts
const runtime = createThreadRuntime({
  backend: (threadId, stored) => aiSdkBackend(new Chat({ id: threadId, messages: stored, transport })),
  threads: threadListAdapter, // optional: without it, one thread
  history: historyAdapter,    // optional: without it, nothing persists
  attachments,                // optional (D10)
});
```

- **`ThreadListAdapter`** (host): `list({ cursor, view }) → { threads: Thread[]; cursor? }`, and optional `create()`, `rename(id, title)`, `archive(id)`, `unarchive(id)`, `delete(id)`. A missing method hides its menu item.
- **Thread state** is `threads` (the host's list, with `status`, `waitingSince` and `unread` overlaid from runs), `threadId` (current), and per thread its tree, run and queue.
- **Switching** keeps the old thread's run going (D6), loads the new one's history, and creates its backend with the stored path.
- **`HistoryAdapter`**: `load(threadId) → StoredTree | null` and `save(threadId, tree)`. It keeps the whole tree, branches included; the app chooses where (§10, default 1). The default, `createIndexedDBHistory({ name })`, stores one `StoredTree` per thread in IndexedDB through `idb-keyval`, so branches survive a reload with any server. A host with a server store writes its own adapter over the same two methods. The runtime saves when a send is accepted (so a reload before the first chunk keeps the person's message), when a run ends, and after a branch switch; never per chunk.
- **Stored tree and server path.** On opening a thread, the stored tree gives the shape and `head`; the backend's first snapshot (the server's path, for the AI SDK) is then reconciled into it by D5's rules, so a server path newer than the stored tree extends it rather than replacing it. With the AI SDK, the server keeps the active path as it does today, and the history adapter keeps the tree around it.
- **Unread.** A run that ends in a thread that isn't current sets `unread`; opening the thread clears it.
- **Drafts.** Composer's `draftKey` is the thread id, so its existing draft storage keeps one draft per thread.

### D10. Attachments

```ts
interface AttachmentAdapter {
  accept: string; // as File Input's `accept`
  upload(file: File, options: { signal: AbortSignal; progress(value: number): void }): Promise<{ url: string; mediaType: string; name: string }>;
}
```

- Without an adapter, files go to the backend as `File`s, as today.
- With one, files upload as they're added: Attachments and Uploader read each file's progress and error from the runtime, and Send waits for uploads to finish. A removed file aborts its upload.
- The draft then carries uploaded entries (`{ url, mediaType, name }`, D4). The AI SDK backend sends them as file parts by URL (`sendMessage({ text, files: FileUIPart[] })`), built from plain objects, so the adapter still imports only `ai` types.
- A failed upload keeps its chip with Retry and isn't sent.

### D11. Resume

- **On opening a thread**, the runtime calls `backend.reconnect()` whenever the backend has it. Stored messages carry no "ended" mark that would let the client guess, and the server knows: the AI SDK backend calls `resumeStream()`, and a 204 leaves the thread idle.
- **Stop with resume on** needs the host's stop endpoint (§0). `aiSdkBackend` takes `stop?: (chatId) => Promise<void>`, calls it before `chat.stop()`, and warns once in development when `resume` is on without it.
- **Connection.** A backend that knows its connection (ACP through its bridge) reports `connection: "online" | "reconnecting" | "offline"` in its snapshot; Connection Status reads it. The AI SDK has no connection state, so the AI SDK backend reports none.
- **Durable runs** (Workflow SDK) are a later backend (§9).

### D12. The AI SDK backend: an upgrade, not a rewrite

`aiSdkBackend(chat, options)` wraps today's `createChatView`:

- `snapshot()` is `view.read(chat)` with each `UIMessage` beside its mapped `Message`.
- `setHistory(path)` calls `setMessages(path)` when the chat has it (React), sets `messages.value` on a Vue ref, else sets `chat.messages` (`AbstractChat`).
- `send` is `actions.submit`; `regenerate` is `chat.regenerate()` after the runtime set the history; `resumeTurn` is `chat.sendMessage()`; `stop`, `respond` and `reconnect` as above.
- **The logical turn.** The pinned `AbstractChat` reports `ready` before it decides whether `sendAutomaticallyWhen` sends again. The backend keeps `turn: "streaming"` until the promise of the `sendMessage`, `regenerate` or `resumeTurn` it started settles, and for a chat it didn't start (an approval answered elsewhere) until a microtask after `ready` shows no new request. Task 3 tests a deferred automatic decision.
- **How a turn ended.** Without help, the backend knows `cancelled` (its own Stop) and `error` (`status`). `finishReason` reaches it only through `onFinish`, which can't be added to a chat after it's made, so the backend exposes `backend.onFinish` for the host to pass in: `useChat({ onFinish: backend.onFinish })`, or `chatInit(init)` for a `Chat` the runtime's factory makes. Without it, `length` reads `complete` and Continue isn't offered.
- `ChatLike` gains the optional `setMessages` and `resumeStream`. Every 0.10 signature stays.
- **`ai-chat` keeps its API.** `ChatConversation chat={chat}` becomes a one-thread runtime over `aiSdkBackend(chat)`, so 0.10 hosts gain branches, edit and run state with no change. `RuntimeConversation runtime={runtime}` is the multi-thread form.

### D13. The ACP backend and a thin bridge

- **Adapter.** `acpBackend(connection, { sessionId, toolViews? })` takes a structural `AcpConnectionLike` (`prompt`, `cancel`, `loadSession?`, `setMode?`) and returns a `ThreadBackend` plus the two client handlers the host wires into the SDK's client: `sessionUpdate(params)` and `requestPermission(params)`.
- **Mapping:**

| `session/update` | Becomes |
| --- | --- |
| `user_message_chunk`, `agent_message_chunk` | text parts of the user and assistant messages, grouped by `messageId` when given, else by turn |
| `agent_thought_chunk` | a reasoning part |
| `tool_call`, `tool_call_update` | a tool step, merged by `toolCallId`; `title` is the call's title; status `pending` → `pending`, `in_progress` → `running`, `completed` → `complete`, `failed` → `error` |
| tool content `diff` | the call's output as `{ diff: { path, oldText, newText } }`, which the composition components (D14) draw with Diff |
| tool kind `execute` | the call's text content as output, drawn with Terminal; terminal content (`terminalId`) isn't produced, since the bridge declares no `terminal` capability |
| tool kind | `StepGroupItem.kind` (`read`, `edit`, `execute`, …) |
| `plan` | a plan step (Plan component), entries' `status` and `content` |
| `current_mode_update` | the thread's mode, for Approval Mode |
| others | ignored |

- `stopReason` sets `ended`: `end_turn` → `complete`, `cancelled` → `cancelled`, `max_tokens`/`max_turn_requests` → `length`, `refusal` → `refusal`.
- **`session/load`** replays history; the backend turns the replay into the stored path, so ACP threads reload without a `HistoryAdapter`.
- **Bridge.** A plain WebSocket relay, not the SDK's experimental WebSocket client (§10, default 4). One docs example, `apps/docs/examples/guides/acp-bridge.ts`: a Node script that spawns an ACP agent over stdio and relays newline-delimited JSON-RPC over one WebSocket. It declares no `fs` or `terminal` client capability, so the agent does its own file and terminal work. It's an example, not a package: no auth, no multi-session, local use only, and the docs say so.

### D14. How components read the runtime

Each layer's `runtime` file exports glue (`useRuntime(runtime, select)` or the framework's equivalent, D3) and the composition components, which the guard treats as composition files, as it does `ai-chat`.

Rendering a message's parts moves first: `ai-chat`'s `ChatMessageParts` is written over AI SDK shapes and draws only tool steps. A neutral `RuntimeMessageParts` (over `Message`, every `Step` kind: tool, reasoning, plan, terminal, subagent) moves into `runtime`, and `ChatMessageParts` becomes a typed wrapper over it, so `ai-chat` depends on `runtime` and not the other way round.

- **`RuntimeConversation`**: Conversation over the current thread's path, each row a Message through `ChatMessageParts`'s part mapping.
- **`RuntimeComposer`**: Composer with Queue docked.
- **`RuntimeThreadList`**: Thread List over `threads`.

| Component | Reads | Calls |
| --- | --- | --- |
| Conversation | path messages; `status` from history loading (`loading`, `error`) | `onRetry` → reload history |
| Message | `status`, `branches[id]`, `createdAt`, run `durationSeconds` and `lastActivityAt` | `onEdit` → `edit`, `onRegenerate` → `regenerate`, `onBranchChange` → `switchBranch`, `onRetry` → `retry`, `onContinue` → `resumeTurn` |
| Composer | `running`, `steerMode`, capabilities, thread id as `draftKey` | `onSubmit` → `send`, `onStop` → `stop`, `onSteer` → `steer` or stop-and-send |
| Queue | the thread's `queue` | `onSend`, `onEdit`, `onRemove`, `onReorder` |
| Tool, Confirmation, Terminal, Diff | the step and its `Approval` | `respond` |
| Question | not in this phase (D6) | none |
| Plan | plan steps | none (ACP plans aren't accepted by the client) |
| Step Group | the run's `steps` | none |
| Subagent | subagent steps the backend reports; none from the AI SDK or ACP v1 | none |
| Checkpoint | none: code checkpoints are the host's | `onRestore` for `"conversation"` or `"both"` calls `rewind`; `"code"` stays the host's |
| Thread List, Thread Search | `threads` with run status overlaid, `threadId` | `onSelect` → `switchThread`, `onNew` → `newThread`, rename, archive, delete through the adapter |
| Connection Status | the backend's `connection` | `onRetry` → `reconnect` |

The runtime adds no primitive, token or stylesheet. A missing look is a component gap, reported in the PR.

### D15. Testing without a model

- **Unit (core):** the tree's reconcile, edit, regenerate, switch, rewind, export and import as a table over a fake `ThreadBackend`; run derivation over every row of D6; queue rules; thread switching with a run kept alive. Fixed clocks, no timers.
- **AI SDK backend:** the 0.10 mock agent (`tests/fixtures/shared/ai-sdk.ts`) through a real `AbstractChat`: edit makes a sibling and keeps the original; regenerate likewise; a switch writes the path back and the next send continues from it; stop reads `cancelled`; resume hits a fake transport's `reconnectToStream`.
- **ACP backend:** recorded `session/update` and `session/request_permission` sequences replayed through an in-memory connection (the SDK's stream API over a `TransformStream` pair). No agent process runs in tests.
- **Browser:** each layer's fixture gains a `runtime` case: branches (edit, regenerate, switch), two threads with a run going in the background, a queue that drains, an approval that makes the thread "Needs you". `parity.spec.ts` and `hydration.spec.ts` list it.
- **Budgets:** a chunk among 10 and 500 messages, with 20 threads, renders only the last row's parts, as 0.10's does.

### D16. Docs

One page per task, tabs for React, Vue, Svelte, Solid and Web Components, live examples running the code they show:

| Page | Content |
| --- | --- |
| `guides/runtime.mdx` | new: `createThreadRuntime`, the backend contract, runs and their status |
| `guides/branches.mdx` | new: edit, regenerate, switch, rewind |
| `guides/threads.mdx` | new: the thread list and history adapters, runs in the background |
| `guides/ai-sdk-chat.mdx` | gains "From one chat to threads" |
| `guides/acp.mdx` | new: the ACP backend and the bridge example, with its limits |
| `adapters/ai-sdk.mdx` | `aiSdkBackend` |

## 4. API shape

```ts
const runtime = createThreadRuntime({ backend, threads, history, attachments });

runtime.store.get();
// { threadId, threads, thread: { path, branches, run, queue, capabilities, connection }, runs }
runtime.send(draft); runtime.stop(); runtime.steer(draft);
runtime.edit(messageId, draft); runtime.regenerate(messageId);
runtime.switchBranch(messageId, index); runtime.rewind(messageId); runtime.retry(messageId);
runtime.respond(approvalId, decision);
runtime.queue.send(id); runtime.queue.edit(id); runtime.queue.remove(id); runtime.queue.move(id, index);
runtime.switchThread(id); runtime.newThread(); runtime.renameThread(id, title); runtime.archiveThread(id);
runtime.update(); // for backends that don't notify (D4)
runtime.dispose();
```

`send` and `steer` settle on acceptance (D7); every other method settles when its backend call does, so components' pending locks work as they do today. A method whose capability is missing is `undefined`, not a no-op.

## 5. API compatibility

Additive. `ChatLike` gains optional members; `createChatView`, `fromUIMessages` and every `ai-chat` export keep their signatures. The new entry `./adapters/acp` adds `@agentclientprotocol/sdk` as an optional peer at `>=2.12.1 <3`. Release: one minor changeset per task, as 0.11.

## 6. Scope

In: the runtime core (D2–D11), the IndexedDB history default (D9), Confirmation's Always deny (D8), the AI SDK backend (D12), the ACP backend and bridge example (D13), per-layer bindings and the three composition components (D14), the docs pages (D16).

Out:

- **Scroll following, anchoring, history paging and work-row folding:** phase 2, the run timeline engine. This phase renders the path through Conversation as it is.
- **Review surfaces** (Diff decisions across a run, file checkpoints): phase 3.
- **Composer internals** (mentions, slash commands from ACP's `available_commands_update`): phase 4.
- **A packaged bridge, ACP v2, `session/fork`, and the ACP `fs`/`terminal` client capabilities.**
- **Workflow SDK durable runs:** §9.
- **New components, primitives, tokens or stylesheets.** Always deny (D8) is the one change to an existing component.

## 7. Quality bar

- Every row of D5, D6 and the D8 and D13 tables is a unit case.
- The AI SDK browser case passes on every layer; the ACP case runs in React and Web from recorded sessions.
- Light and dark screenshots of each guide's example at 1280 and 390 px.
- Keyboard pass on the branch picker, the queue and the thread switch.
- `createThreadRuntime` alone bundles under a new `size-budget.json` line, set once from the measured number.
- `npm run check` passes once before each push.

## 8. Risks

- **Reconciling a linear backend into a tree.** A backend that rewrites an earlier message's id (or a host that calls `setMessages` itself) looks like a new branch. Mitigation: reconcile by id only, document that the host should go through the runtime, and test a host `setMessages` that drops the tail.
- **Branches and server persistence.** The AI SDK server stores the path it was last sent. A branch switch followed by a reload shows the server's path unless the `HistoryAdapter` keeps the tree. The threads guide shows both setups.
- **Resume and stop.** A host that turns `resume` on without a stop endpoint gets a Stop that doesn't stop (§0). The development warning (D11) and the guide cover it.
- **Concurrent runs.** Keeping backends alive off screen holds connections. The runtime disposes idle backends (D6); a host with many parallel runs bounds them with its own server.
- **ACP churn.** v2 changes the prompt lifecycle and tool updates. The adapter reads v1 only and pins the SDK peer below 3. The bridge is an example, so a protocol change touches docs, not the package.
- **Browser bridge security.** The example spawns a local agent with the person's permissions. Its page says it's for local development and binds to `127.0.0.1`.
- **Size.** The runtime must stay out of bundles that don't use it. The `imports` budget line catches a component that starts importing it.

## 9. Later phases

- **Phase 2, run timeline engine:** follow and release rules, scroll anchoring for a new run and prepended history, history paging (`HistoryAdapter.loadEarlier`), and folding a run's work into Step Group rows that keep pending approvals visible.
- **Phase 3, review surfaces:** a run's diffs and checkpoints as one review, Keep and Undo across files.
- **Phase 4, composer engine:** mentions, slash commands, and modes from the backend. Questions an agent asks (a neutral input-request record, `awaiting-input`, Question wired to `answer`) join here or in their own small phase, once a backend reports them.
- **Phase 5, agent workspace template:** a starter that puts Sidebar, Thread List, Conversation, Composer and the review surface on one runtime.
- **Durable runs:** a `workflowBackend` over `WorkflowChatTransport` once the `ai` pin reaches 7.1.1, with its own spec. It maps a hook or webhook pause to `awaiting-input` and `sleep` to a waiting run.
- **ACP after v1:** `session/fork` gives ACP threads branches once it leaves draft; v2's `state_update` maps onto `RunStatus` directly.

## 10. Coordinator defaults

The four open questions from review were decided by the coordinator, using its recommendations, while the user was away. Each is a default the user can still change; the decisions above follow them.

1. **Branch storage:** the `history` adapter keeps the whole tree, and the app chooses where. An IndexedDB adapter ships as the default (D9).
2. **ACP `reject_always`:** an "Always deny" choice, paired with Always allow (D8).
3. **Queue after a failed or stopped run:** it holds until the person sends their next message (D7).
4. **ACP bridge:** a plain WebSocket relay, with no experimental SDK client (D13).
