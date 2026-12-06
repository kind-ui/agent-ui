# Agent UI on the AI SDK: design

Status: proposed 2026-12-05, for review in the plan PR. Nothing is built yet.

Plan: [`docs/superpowers/plans/2026-12-05-agent-ui-ai-sdk-native.md`](../plans/2026-12-05-agent-ui-ai-sdk-native.md).

Supersedes the run runtime design (`2026-12-04-agent-ui-run-runtime.md`) and its plan. That design built our own thread runtime, store, queue, backend contracts, ACP backend and bridge. The AI SDK now ships most of it, so this design drops it.

## 0. Verified claims

Every claim was checked on 2026-12-05 against the AI SDK docs export ([ai-sdk.dev/llms.txt](https://ai-sdk.dev/llms.txt), 562 pages), the installed packages (`ai@7.0.173`, `ai@7.1.1`, `@ai-sdk/harness@1.0.203`, `@ai-sdk/harness-claude-code@1.0.207`, `@ai-sdk/harness-opencode@1.0.206`, `@ai-sdk/svelte@5.0.191`) and npm metadata. Corrections to the superseded design are in bold.

### The runtime

| Claim | Verdict | What's true |
| --- | --- | --- |
| Every framework we ship has an AI SDK chat. | Partly | React and Vue have `useChat`; Svelte and Angular have the `Chat` class ([framework support](https://ai-sdk.dev/docs/ai-sdk-ui/overview)). **Solid is a community package**, and neither `ai-sdk-solid@0.2.0` (`ai@^5`, Solid 1) nor `@kodehort/ai-sdk-solid@1.0.4` (`ai@^6`, Solid 1) supports AI SDK 7 or Solid 2. `@ai-sdk/solid@1.2.13` is from AI SDK 4. Our Solid and Web `createChat` over `AbstractChat` stays. |
| The chat queues messages sent while a turn runs. | Confirmed, experimental | `useChat({ experimental_queue: true })` gives `experimental_queuedMessages`, `experimental_removeQueuedMessage(id)` and `experimental_sendQueuedMessageNow(id)`. The queue waits on approvals and client tool results, pauses on stop or error, and clears on edit or regenerate. There's no reorder; to edit, remove and send again, which goes to the end. `sendMessage` resolves once the message is queued. The queue is in memory only ([queueing messages](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot#queueing-messages)). |
| The AI SDK steers a running turn. | Confirmed, experimental, server side | `experimental_createSteering()` with `steer(text, { interrupt? })` and `queue(text)` on `streamText`, `generateText` and `ToolLoopAgent` ([steering](https://ai-sdk.dev/docs/agents/loop-control#steering)). **`HarnessAgent` has its own `experimental_steer({ session, text })`** (`@ai-sdk/harness` `agent/index.d.ts`). `WorkflowAgent` doesn't support steering. The UI stream carries a `steering-message` part, which `useChat` places in the assistant message. **`useChat` has no steer call**: the client reaches the running turn through an endpoint of the host's. |
| Edit and regenerate keep the old messages. | Wrong | `sendMessage({ messageId })` truncates after a user message and replaces it; `regenerate({ messageId })` drops the tail. Nothing keeps branches ([chatbot](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot)); the docs never mention branches. |
| The AI SDK persists chats. | Recipe only | Persistence is the host's: `id` and stored `messages` into `useChat`, a save in `toUIMessageStream({ onEnd })`, optionally only the last message sent ([persistence](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-message-persistence)). Stores exist in the ecosystem: `@upstash/agentkit-ai-sdk`'s `createChatHistory` has `saveChat`, `getChat`, `listChats`, `searchChats` and `deleteChat` ([Upstash AgentKit](https://ai-sdk.dev/providers/community-providers/upstash-agentkit)); Chat SDK's Web adapter keeps history in its state adapter ([Chat SDK Web adapter](https://ai-sdk.dev/docs/ai-sdk-ui/transport#chat-sdk-web-adapter)). No package has a thread-list UI. |
| Streams resume after a reload. | Confirmed | `useChat({ resume: true })` and `resumeStream()`; `stop()` is then only a disconnect, so an explicit Stop needs a stop endpoint that saves the partial message and cancels the producer ([resume streams](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-resume-streams#stop-an-active-resumable-stream)). |
| Durable runs reach `useChat`. | Confirmed | `WorkflowChatTransport` (`@ai-sdk/workflow/client`) reconnects through `GET {api}/{runId}/stream` when a stream ends without `finish`, with `maxConsecutiveErrors`, `onChatSendMessage` and `onChatEnd` ([workflow transport](https://ai-sdk.dev/docs/ai-sdk-ui/transport#workflow-transport), [WorkflowAgent](https://ai-sdk.dev/docs/agents/workflow-agent#resumable-streaming-with-workflowchattransport)). The Workflow SDK's own `workflow web` is an operator tool, not an end-user UI ("CLI and Web UI" in [workflow-sdk.dev/llms.txt](https://workflow-sdk.dev/llms.txt)). |
| `@ai-sdk/workflow` needs a newer `ai`. | Confirmed | `@ai-sdk/workflow@2.0.123`, `@ai-sdk/harness@1.0.203` and every framework package depend on exact `ai@7.1.1` (npm `dependencies`, not peers). **A host on our dev pin, `7.0.173`, installs two copies of `ai`.** |

### Approvals

| Claim | Verdict | What's true |
| --- | --- | --- |
| Approvals have states the UI can show without asking. | Confirmed | `approval-requested` and `approval-responded` carry `approval.isAutomatic`, `approval.reason`, `approval.requestReason` and an opaque `approval.descriptor`; denials end `output-denied` ([tool usage](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage#tool-execution-approval)). Present in `7.0.173` and `7.1.1`. |
| The server can stop forged approvals. | Confirmed, experimental | `experimental_toolApprovalSecret` HMAC-signs each request and fails closed on replay, on `streamText`, `ToolLoopAgent` and `WorkflowAgent` ([security](https://ai-sdk.dev/docs/agents/tool-approvals#security-considerations)). |
| The AI SDK remembers "always allow". | Wrong | Nothing remembers a decision. `toolApproval` is a per-tool status or a function, and `@ai-sdk/policy-opa` moves the rules into OPA policies ([policy approvals](https://ai-sdk.dev/docs/agents/policy-tool-approvals)). Our `createApprovalRules` and `toolApprovalWithRules` aren't duplicates. |
| Approval requests expire. | Wrong | No expiry exists in the SDK. Our client-side expiry isn't a duplicate either. |
| Harness built-in tools take `toolApproval`. | **Wrong** | **`toolApproval` covers host tools only. Built-ins follow `permissionMode` (`allow-all`, `allow-edits`, `allow-reads`), and their approvals apply to one call** ([harness tools](https://ai-sdk.dev/docs/ai-sdk-harnesses/tools#tool-approvals)). Codex, Cursor, GitHub Copilot and Grok Build have no built-in approvals at all ([adapter capabilities](https://ai-sdk.dev/docs/ai-sdk-harnesses/harness-adapters#adapter-capabilities)). |

### Coding agents

| Claim | Verdict | What's true |
| --- | --- | --- |
| Coding agents stream through a normal route and `useChat`. | Confirmed, experimental | `HarnessAgent` (`@ai-sdk/harness/agent`) runs a harness adapter, and its stream goes through `toUIMessageStream` to `useChat`. The route keeps a session per chat (`createSession({ sessionId, resumeFrom })`, `session.detach()`) instead of replaying history ([harness UI](https://ai-sdk.dev/docs/ai-sdk-harnesses/ui)). Ten adapters ship, among them `@ai-sdk/harness-claude-code`, `-codex`, `-cursor`, `-github-copilot`, `-opencode` and `-pi`, plus `-acp` for any ACP v1 agent ([adapters](https://ai-sdk.dev/docs/ai-sdk-harnesses/harness-adapters)). |
| The superseded plan's ACP backend and bridge are needed. | **Wrong** | **`@ai-sdk/harness-acp` owns the ACP bridge, client, event translation and approvals** ([ACP harness](https://ai-sdk.dev/providers/ai-sdk-harnesses/acp)). The community `@mcpc-tech/acp-ai-provider` and the `ai-sdk-provider-*-cli` packages are model providers, so they lose sessions and permissions; the harness adapters replace them. |
| Harness tools share names. | Confirmed | Built-ins use `read`, `write`, `edit`, `bash`, `grep`, `glob` and `webSearch` where they can, with the native name in `providerMetadata[harnessId].nativeToolName` ([harness tools](https://ai-sdk.dev/docs/ai-sdk-harnesses/tools#native-tool-names)). Others keep native names: Claude Code `TodoWrite`, `Agent`, `NotebookEdit`; OpenCode `todowrite`, `agent`, `ls`, `webfetch`; Codex `apply_patch`, `view_image`. Built-in outputs are typed `unknown`. |
| Harness inputs are enough for Terminal, Diff and Plan. | Confirmed | Claude Code `edit` is `{ file_path, old_string, new_string, replace_all? }`, `write` `{ file_path, content }`, `bash` `{ command, description?, … }`, `TodoWrite` `{ todos: { content, status, activeForm }[] }`, `Agent` `{ description, prompt, subagent_type?, … }`. OpenCode `todowrite` is `{ todos: { content?, status?, priority? }[] }` and `agent` `{ agent?, prompt?, description? }` (adapters' `dist/index.d.ts`). |
| Harnesses ask the person questions. | Confirmed | `askUserQuestions` is a client tool: `{ questions: { id, question, header?, options?, allowMultiple?, allowFreeForm? }[] }`, answered with `{ action: "answered", answers }`, `"partially-answered"`, `"declined"` or `"cancelled"` through `addToolOutput` (`@ai-sdk/harness` `agent/index.d.ts`). **Our `ChatLike` has no `addToolOutput`.** |
| File changes and compaction arrive as parts. | Confirmed | Dynamic, provider-executed tool parts: `fileChange` with input and output `{ event: "create" \| "modify" \| "delete", path }`, and `compaction` with output `{ trigger, summary, tokensBefore?, tokensAfter? }` (`@ai-sdk/harness` `agent/index.js`). `session.compact()` compacts on request. |
| Sub-agent progress streams. | Confirmed | A tool whose `execute` yields gives preliminary outputs (`part.preliminary`), often a whole `UIMessage` ([subagents](https://ai-sdk.dev/docs/agents/subagents#rendering-subagents-in-the-ui-with-usechat)). Claude Code adds raw `task_progress` parts. |

### The ecosystem

| Project | Verdict | Why |
| --- | --- | --- |
| Workflow SDK | Integrate with | Durable runs reach the UI through `WorkflowChatTransport`; Plan Task 7 binds Connection Status to it. |
| eve | Later, separate adapter | Its client `useEveAgent` (React, Vue, Svelte, Solid) has its own message and `interaction` parts and NDJSON events, not UI messages ([frontend](https://eve.dev/docs/guides/frontend.md)). Agent UI could be its UI, but through an `adapters/eve`, not this phase. |
| json-render | Integrate with, docs only | Inline mode puts specs in data parts over `useChat` ([AI SDK integration](https://json-render.dev/docs/ai-sdk.md)); our `data` renderers host its renderer. |
| Streamdown | Keep ours | React only, on react-markdown. Our engine already uses its `remend`, and the Markdown view must run in five layers. `@streamdown/code`'s token API fits Code Block's `highlight` option as a recipe. |
| Chat SDK | Integrate with | A server bot framework; its Web adapter serves `useChat` and keeps history, so it's one thread store (Task 5). |
| just-bash | Adopt, dev only | A simulated bash with a virtual filesystem (`just-bash@3.6.2`, Apache-2.0) and `@ai-sdk/sandbox-just-bash`: real command output for Terminal and harness examples and tests without a shell. |
| Coding agents (harness adapters) | Integrate with | Task 3's presets render their parts. |
| agent-browser | Not relevant | A browser automation CLI for agents; it emits no UI parts. |
| skills.sh | Done | `npx skills add kind-ui/agent-ui` already installs our skill through `skills.sh.json`. |

## 1. Principle

The AI SDK is the runtime. It sends, streams, queues, steers, approves, resumes, persists (by recipe) and runs coding agents. Agent UI adds:

1. **Components**, on UI SDK, in five layers.
2. **Thin bindings** from AI SDK state and calls to those components: the existing `createChatView` and each layer's `ai-chat`.
3. **Only what the AI SDK lacks**, built on its public API: branches, a thread list over the host's chat store, run summaries, presets that know coding agents' tools, and approval rules.

Nothing in this phase owns a store, a protocol, a backend contract or a queue.

## 2. Gap analysis

What drives each component, whether the adapter maps it today, and the real gap.

| Component | AI SDK data | Mapped | Gap |
| --- | --- | --- | --- |
| Conversation, Message | `messages`, `status`, `error`, `metadata` | Yes | Steering parts (Task 1). Branch controls have no data (Task 6). Delivery "queued" and "steering" (Task 2). |
| Composer, Attachments | `sendMessage`, `stop`, files | Yes | Sending while running, Steer and Stop and send (Task 2). |
| Queue | `experimental_queuedMessages`, remove, send now | No | Task 2. Reorder isn't in the SDK, so it's not offered. |
| Tool, Confirmation | tool parts, approvals | Yes | `addToolOutput` (Task 1). Built-ins can't be always-allowed (Task 1). |
| Terminal, Diff | tool input and output | Presets | Harness `bash`, `edit`, `write`, `apply_patch`, `fileChange` (Task 3). |
| Plan, Task | tool input | No | `TodoWrite`, `todowrite` (Task 3). |
| Subagent | tool input, preliminary output | No | `Agent`, `agent`, nested `UIMessage` outputs (Task 3). |
| Question | client tool | No | `askUserQuestions` through `addToolOutput` (Task 3). |
| Step Group, Status, indicators | `step-start`, tool states, `status` | Partly | `step-start` is dropped; a turn's summary isn't derived (Task 4). |
| Context Meter | `messageMetadata` usage, `compaction` | No | Usage from metadata, compaction rows (Tasks 3 and 4). |
| Thread List, Thread Search | host's chat store | No | Task 5. |
| Connection Status | resumable or durable transport | No | Task 7. |
| Approval Mode, Model Control | `permissionMode`, `model` | Host | Recipes only: harness `model` changes per turn through `prepareCall`; `permissionMode` is per agent (Task 3 docs). |
| Checkpoint | none | Host | No AI SDK or harness API rewinds files. Out of scope. |
| Reasoning, Sources, Markdown, Generated Image, Document | text, reasoning, sources, files | Yes | None. |

## 3. Regressions in the merged adapter

| # | Risk | Fix | Task |
| --- | --- | --- | --- |
| R1 | Dev pin `ai@7.0.173`, while the harness, workflow and framework packages depend on `7.1.1`. Tests don't run the `ai` that hosts install. | Pin `ai`, `@ai-sdk/react`, `-vue` and `-svelte` to the `7.1.1` line. Keep the peer floor `>=7.0.173 <8`, and compile the type tests against the floor in `check:package`. | 1 |
| R2 | `steering-message` parts map to a `data` part named `steering-message`, so a steered message renders nothing, or raw data. | Map the part to a user turn inside the assistant message (D3). | 1 |
| R3 | `ChatLike` has no `addToolOutput`, so client tools and harness questions can't be answered through the view. | Add it, optional on `ChatLike` (it's on every AI SDK chat). | 1 |
| R4 | Always allow is recorded twice: the server's automatic approval carries `reason` ("Always allowed in this chat"), and the client keeps an `allowed` map by approval id. After a reload with a new storage, the words go. | Read the words from `approval.reason` when `isAutomatic`; drop the `allowed` map. | 1 |
| R5 | `toolApprovalWithRules` wraps `toolApproval`, which harness built-ins ignore, so Always allow on `bash` would show but never hold. | `always` is accepted only on tools whose parts aren't `providerExecuted`; presets never set it; development warns. | 1, 3 |
| R6 | Expiry timers run only while a page is open, and with `sendAutomaticallyWhen` an idle page sends a follow-up. | Not a duplicate of the SDK. Keep, document that it's client-side, and test a denial continuing a harness turn. | 1 |
| R7 | `submit` "settles when the turn ends". With `experimental_queue`, `sendMessage` resolves when queued, so the composer's pending state changes meaning. | With the queue on, `submit` settles on enqueue and the composer never locks. | 2 |
| R8 | `@ai-sdk/svelte` hands its `$state` proxies to `transport.sendMessages`; `DirectChatTransport` clones them and throws `DataCloneError`. | Upstream bug. Document `$state.snapshot` in the Svelte tab and file it upstream; no API of ours. | 1 |
| R9 | `retry` continues with `sendMessage()`, which also resumes a paused queue. | Test that the continuation goes before queued messages, as the SDK documents for automatic follow-ups. | 2 |
| R10 | Typed renderers key by `ToolName<UI>`, but harness `fileChange` and `compaction` are dynamic, so no renderer can target them. Built-in outputs are `unknown`. | A `dynamic` renderer map keyed by tool name; presets narrow outputs at run time. | 3 |
| R11 | Two `ai` copies (R1) give two `UIMessage` types. | Our React, Vue and Svelte bindings import types only; Solid and Web import `AbstractChat` from the host's `ai`. Docs say to keep `ai` and `@ai-sdk/*` on one line. | 1 |

Checked and not regressions: the per-chat view cache (`AbstractChat` still writes only the in-flight message, queued messages aren't in `messages`, steering parts land in the in-flight message); `setOptions`; our types against `InferUITools<typeof agent.tools>`, which the harness docs recommend and which our `ToolName`, `ToolInputOf` and `ToolOutputOf` read unchanged.

## 4. Decisions

### D1. No runtime of our own

The superseded `createThreadRuntime`, `RuntimeStore`, `ThreadBackend`, queue, ACP backend and bridge are dropped. Each layer reads the AI SDK chat with its own reactivity, as `ai-chat` does today.

### D2. Where new code lives

Everything new is in `adapters/ai-sdk/` (framework-free, `ai` types only) and each layer's `ai-chat` composition files. No new primitive, token or stylesheet unless a task names one.

### D3. Steering parts are user turns

A `steering-message` part splits its assistant message in the view: the parts before under the original id, a user message with the part's `parts` and id `<message id>:steer:<part id>`, then the rest under `<message id>:after:<part id>`. Ids are only ever added while the message streams, so no row's key moves to other content (Task 1 found that keeping the original id on the rest moved the earlier row's DOM, focus and open state onto it in every layer). Retry on a piece names the original message, and on a steered message it continues the turn rather than regenerating, which would drop the steer.

### D4. Queue and steering bind to the SDK

Queue reads `experimental_queuedMessages`; Remove and Send now call the SDK. Edit is remove-and-send, so the edited message goes to the end, as the SDK documents; reorder isn't offered. Composer's Steer calls a `steer(text)` the host passes, which posts to the host's endpoint; the recipe uses `experimental_createSteering` for `ToolLoopAgent` and `experimental_steer` for `HarnessAgent`. Without `steer`, Composer offers only Queue.

### D5. Coding-agent presets are data

`harnessTools()` returns a typed renderer map built from `terminalTool`, `diffTool` and new `planTool`, `subagentTool` and `questionTool`, keyed by the common names and each adapter's native names. Presets read inputs defensively, since every adapter's schema differs and outputs are `unknown`. `dynamic: { fileChange, compaction }` renders a compact file row and a context row. Nothing imports `@ai-sdk/harness`.

### D6. Run summaries are derived

`summarizeTurn(message, status)` reads `step-start`, tool states, approvals and `metadata` (`createdAt`, usage, when the host writes them) into Step Group's items, a status, elapsed time and "Needs you". Thread List and Context Meter read the same summary. Nothing is stored.

### D7. Threads over the host's store

`ChatStore` is `{ list(), load(id), remove?(id), rename?(id, title), search?(query) }`. Recipes: the file store from the AI SDK docs, Upstash `createChatHistory` and Chat SDK history. The binding keeps a chat per open thread, so a run keeps going when the person switches, and summarizes each for its row.

### D8. Branches over `setMessages`

The message tree from PR #245 (`createMessageTree`) moves into `adapters/ai-sdk/branches.ts` unchanged in behaviour, without `RuntimeStore` or the backend contracts. Edit and regenerate add a sibling, switching writes the path through the chat's messages setter, and switching is refused while the chat runs. The tree serializes, so a host can save it beside its messages.

### D9. Durable runs reuse the transport

Connection Status reads `WorkflowChatTransport`'s reconnects and a resumable chat's `resumeStream()`. Stop with resume calls the host's stop endpoint first, as the SDK's recipe does.

## 5. Out of scope

- An eve adapter, a Workflow run dashboard, Checkpoint rewind, math and diagrams in Markdown, and the AI SDK's MCP Apps renderer.
- Any new runtime, store or protocol client.

## 6. Risks

- **Experimental APIs.** The queue, steering, harness packages and signed approvals are experimental. Each binding sits behind the SDK's own `experimental_` names, tests pin the shapes, and the docs say so.
- **Harness schemas drift.** Presets read inputs defensively and fall back to Tool, so a renamed field degrades to a plain Tool, not a crash.
- **`ai` duplicates.** R1 and R11.

## 7. Quality bar

Behaviour and tests match the best agent apps: no message lost, switching refused mid-run, runs continuing off screen, every action settling. API design matches the best chat-UI kits: bring your own chat, capability follows the handlers the host passes.
