# Agent UI AI SDK bindings: design

Status: proposed 2026-12-03, for review in the plan PR. Nothing is built yet.

Plan: [`docs/superpowers/plans/2026-12-03-agent-ui-ai-sdk-bindings.md`](../plans/2026-12-03-agent-ui-ai-sdk-bindings.md).

## 0. Verified assumptions

Every claim the direction rests on was checked against primary sources (the AI SDK's published packages and docs, npm metadata, the WebMCP spec) on 2026-12-02. Corrections are in bold.

| Claim | Verdict | What's true |
| --- | --- | --- |
| AI SDK 7 shipped in June 2026. | Confirmed | `ai@7.0.0` was published on 2026-06-25. `7.0.188` is the latest as of 2026-12-02, with patches almost daily. |
| AI SDK 7 added tool-approval policies (`toolApproval`). | Confirmed | `toolApproval` sits on `streamText`, `generateText` and `ToolLoopAgent`. It returns `"approved"`, `"denied"`, `"user-approval"` or `"not-applicable"`, optionally with a `reason`. Tool-level `needsApproval` is deprecated. **Neither has any notion of scope or expiry.** |
| AI SDK 7 added durable `WorkflowAgent` runs. | Confirmed | **It ships in `@ai-sdk/workflow`, not in `ai`.** `@workflow/ai` says it is deprecated in favour of `@ai-sdk/workflow`. |
| AI SDK 7 added top-level reasoning. | Confirmed | `streamText` and `generateText` take a `reasoning` option. |
| AI SDK 7 added `useChat` for Vue, Svelte and Angular. | **Wrong** | Vue and Svelte have had official bindings since 2024, and Angular since July 2025. **The only change in 7 is that Vue got a `useChat` composable back, returning refs; its `Chat` class is deprecated.** Svelte (`Chat` with runes) and Angular (`Chat` with signals) still export only a class. |
| Solid has no official binding. | Confirmed | `@ai-sdk/solid` stopped at 1.2.13 (AI SDK 4 era, Solid 1) and is marked deprecated. A binding is built on `AbstractChat` and `ChatState` from `ai`. |
| Non-React frameworks on the AI SDK have no official components. | **Partly wrong** | **Vue has an official Nuxt-only kit of chat, tool and reasoning components that takes AI SDK messages, and a popular community Vue port of the React kit.** Svelte has only an abandoned work-in-progress port. Angular, Solid and Web Components have nothing. |
| The official React kit is being deprecated at the end of November 2026 and is moving into a React-only copy-in collection. | Confirmed | Its README says so. |
| UI SDK doesn't connect to any model SDK, and nothing links `createAgent` to the AI SDK. | **Wrong** | **UI SDK's docs publish an AI SDK recipe.** It passes `agentTools` to `streamText` as tools without `execute`, runs them in `useChat`'s `onToolCall`, and answers with `addToolOutput`. Direction feature 5 is therefore dropped (§8). |
| Nobody ships end-user UI for durable runs. | Holds | Workflow SDK has developer-facing run inspectors and a human-in-the-loop recipe with a plain button. No end-user component kit was found. |
| Chromium moved `navigator.modelContext` to `document.modelContext` in mid-2026. | The spec move is confirmed. **That Chromium removed the old API is unverified.** | The WebMCP spec moved the getter to `Document` on 2026-05-27 (webmachinelearning/webmcp#184), and Chrome's docs use `document.modelContext`. **This repo never uses `navigator.modelContext`**, because UI SDK's `registerTools` already reads `document.modelContext`. No docs fix is needed. |
| Today's adapter is about 190 lines and maps only messages, status and approvals. | Roughly | It is 224 lines. It also maps text, reasoning, file, source and data parts, and tool titles (§2). |

**The revised wedge:** no kit gives every framework a typed binding to the AI SDK chat, a tool renderer registry, and approval wiring. The React kit and the Vue kits each draw parts in one framework. They leave three things to the app:

- choosing a part's component (a `switch` on `part.type`);
- typing each tool's input and output;
- sending approvals back.

Agent UI ships all three in React, Vue, Svelte, Solid and Web Components (which covers Angular). The behavior lives in one framework-free core, so every layer acts the same.

How this differs from the two Vue kits:

- **The official Nuxt-only kit** draws messages, tool calls and reasoning from AI SDK messages, but only inside Nuxt. It has no registry keyed by tool name, no typed tool renderers, and no approval policy. Its tool part is a collapsible status line, not a decision with an outcome.
- **The community Vue port** copies the React kit: presentational parts, the app's own `switch`, and approvals the app wires by hand.

## 1. What and why

Features 1 to 3 of the direction, in order, are the first moves:

1. **Bindings.** The chat object each framework's AI SDK package returns passes straight into Agent UI. That's `useChat()` in React and Vue, `new Chat()` in Svelte and Angular, and ours in Solid and Web Components. There's no `fromUIMessages`, no hand-wired `onSubmit`, `onStop`, `onRetry` or `onApprove`, and no `switch` on part types.
2. **Approval policies.** `toolApproval` decisions, and a person's Always allow with a scope and an expiry, drive Confirmation's outcome vocabulary from 0.9.
3. **Typed tool renderers.** A registry keyed by tool name, typed from the chat's tools, falling back to Tool. It includes presets that map a tool's output onto Terminal and Diff.

Today a host writes about 60 lines per framework to get a chat on screen (`apps/docs/examples/guides/chat.*`). In Solid and Web Components that includes a hand-written `AbstractChat` subclass. On top of that come about 40 more lines per framework for tools and approvals (`agent.*`). Each host repeats the same mapping and gets the same details wrong:

- **Retry on a turn that failed after an approval.** The examples call `regenerate`, which throws away the assistant message holding the approval. The right call is `sendMessage()` with no message, which continues the turn.
- **Stop.** The examples never mark the stopped message `aborted`, although `MessageStatus` has that value.
- **Automatic approvals.** An automatic approval (`isAutomatic`) shows as a person's decision.
- **Unused fields.** The tool part's `title` and the approval's `requestReason` are dropped.

The bindings fix these once.

Features 4 to 6 are later phases (§8).

## 2. What exists

`packages/agent-ui/src/adapters/ai-sdk/` (224 lines, type-only imports from `ai`, optional peer `ai ^7.0.0`, dev pin `7.0.173`):

| File | Does |
| --- | --- |
| `index.ts` | `fromUIMessages(messages, { status, error }?, { toolTitles }?)`. The chat's status and error go to the last message, and every earlier message is `complete`. Message `metadata` passes through. |
| `parts.ts` | `fromUIMessagePart`: `text`, `reasoning`, `file`, `source-url`, `source-document`, `data-*` and tool parts (static and dynamic) become neutral parts. A tool call becomes a `step` part with a `ToolCall`. Unknown types become `data`, and `step-start` is dropped. `toolTitles` gives each call its words. |
| `approval.ts` | `fromSdkApproval`: `isAutomatic` maps to `auto`, an answered approval to `responded`, otherwise `requested`, with `generation: 0`. `toApprovalResponse` builds the argument for `addToolApprovalResponse`. |
| `status.ts` | `fromChatStatus`: `ready` maps to `complete`. `aborted` is never produced. |

The adapter ignores these AI SDK 7 fields:

- **On tool parts:** `title`, `toolMetadata`, `providerExecuted`, `callProviderMetadata` and `resultProviderMetadata`.
- **On approvals:** `requestReason`, `descriptor`, `signature` and `inputSchemaInput`.
- **Part types:** `custom`, `reasoning-file` and the experimental `steering-message`. These fall through to `data`.
- **On text parts:** `citations`.

How each layer uses the adapter today: none of the five render layers imports it. The docs examples do (`apps/docs/examples/guides/{chat,agent}.{tsx,vue,svelte,solid.tsx,web.ts}`). Each one maps with `fromUIMessages`, renders `Conversation`, `ConversationRow`, `Message` and `Markdown` itself, and wires Composer and Tool by hand. In detail:

- The Vue example uses the `Chat` class, which AI SDK 7 deprecated.
- The Solid and Web examples each carry the same 30-line `AbstractChat` subclass behind a `Proxy`.

The guard (`scripts/check-ui-sdk-usage.mjs`) keeps `ai` out of every render file.

## 3. Decisions

### D1. Supported range: AI SDK 7, from `7.0.173`

- **Peer dependency:** `ai` becomes `">=7.0.173 <8"`, still optional. The dev pin stays exact at `7.0.173`, and an upgrade is its own PR, as UI SDK's are.
- **Framework packages:** the docs and fixtures pin each framework's package to the version whose `ai` is exactly the pin: `@ai-sdk/react@4.0.177`, `@ai-sdk/vue@4.0.173` and `@ai-sdk/svelte@5.0.173`. Angular is shown, not tested, with `@ai-sdk/angular@3.x`.
- **Churn check:** `check:package`'s scratch app already installs the packed tarball. It now compiles `tests/types/with-ai` twice: once against the pin and once against the newest `ai@7`. A rename in a patch release fails there before a user meets it.
- **What we read:** only fields AI SDK 7 documents. Experimental fields (`experimental_queuedMessages`, `steering-message`) are passed through as data or left out.

### D2. Bindings: one framework-free core, a thin layer per framework

**Core** (`adapters/ai-sdk/chat.ts`, type-only `ai` imports, no framework):

```ts
/** What every framework's AI SDK chat has. React's `useChat()` return, Svelte and Angular's `Chat`, ours. */
interface ChatLike<UI extends UIMessage = UIMessage> {
  readonly id: string;
  readonly messages: readonly UI[];
  readonly status: ChatStatus;
  readonly error: Error | undefined;
  sendMessage(message?: { text: string; files?: FileList | FileUIPart[] }): Promise<void>;
  regenerate(options?: { messageId?: string }): Promise<void>;
  stop(): Promise<void>;
  addToolApprovalResponse(response: { id: string; approved: boolean; reason?: string }): void | PromiseLike<void>;
}

function createChatView<UI extends UIMessage>(options: ChatViewOptions<UI>): ChatView<UI>;
```

`createChatView` returns a `ChatView` with two members:

- **`read(chat)`** returns `{ messages, status, running }`, where `messages` is `Message[]`. The last message is mapped again on every read. Every earlier `UIMessage` is cached by object identity in a `WeakMap`, so a streamed chunk maps one message, not the whole history. The last message can't be cached: `AbstractChat` writes the same stream message object on every chunk, and only some states copy it (React's `snapshot` clones the parts; Angular's and the deprecated Vue `Chat`'s `snapshot` return it as is). Once a turn ends, `AbstractChat` never touches its message again.
- **`actions(chat)`** returns the handlers the components take: `submit(draft)`, `stop()`, `retry(messageId)`, `approve(approval, decision)`, `deny(approval, decision)` and `alwaysAllow(approval, decision)`.

`ChatViewOptions` holds `tools` (D6), `approvals` (D4) and `toolTitles`. `toolTitles` is kept for 0.9 hosts, and a renderer's `heading` supersedes it.

The core's behavior, fixed in one place:

- **Retry:** an assistant message that failed after an approval or a tool output is continued with `sendMessage()` and no message. Any other failed message is regenerated with `regenerate({ messageId })`.
- **Stop:** `stop()` remembers the last assistant message's id. Until the next send, that message reads `aborted`, so Message shows "Stopped".
- **Pending sends:** `submit` returns `sendMessage`'s promise, so the composer stays pending until the turn ends (the 0.9 guide's behavior).
- **Running:** `running` is `status` being `submitted` or `streaming`. Composer's Stop and steering read it.
- **New fields:** each tool part's `title` becomes the call's `title` when no renderer heading or `toolTitles` entry words it.

**Per layer**, a registry item `ai-chat` (`-vue`, `-svelte`, `-solid`, `-web`) wraps the core in the framework's reactivity and renders the existing components. It adds no primitive, no style and no token.

| Layer | The chat it takes | Exports |
| --- | --- | --- |
| React | `useChat()`'s return, as is | `ChatConversation`, `ChatComposer`, `ChatMessageParts`, `useChatView` |
| Vue | `useChat()`'s return (refs, unwrapped with `toValue`) or the deprecated `Chat` | the same three components, `useChatView` |
| Svelte | `new Chat()` from `@ai-sdk/svelte` | the same three components (`ai-chat/` folder) |
| Solid | `createChat(init)` from this item, a `Chat` on `AbstractChat` with a Solid 2 store as its `ChatState` | the same three components, `createChat` |
| Web Components | `createChat(init)` from this item, a `Chat` with `subscribe(listener)`, or any `ChatLike` plus your own update call | `createChat`, `bindChat(chat, { conversation, composer, tools })` |

React usage:

```tsx
const chat = useChat({ sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses });

<ChatConversation chat={chat} tools={tools} aria-label="Chat" emptyTitle="Ask anything" />
<ChatComposer chat={chat} aria-label="Message" placeholder="Ask anything" />
```

The three components:

- **`ChatConversation`** renders a `Conversation` with a `ConversationRow` and a `Message` per message, and the message's parts through `ChatMessageParts`.
- **`ChatComposer`** renders a `Composer` wired to `submit` and `stop`. A host's own `Composer` children (Model Control, Context Meter) go inside it, as with Composer.
- **`ChatMessageParts`** renders one message's parts for a host that lays out messages itself.

`ChatMessageParts` draws each part kind with these components:

| Part | Component |
| --- | --- |
| text | Markdown, streaming while the part streams |
| reasoning | Reasoning |
| tool | the renderer for its name, else Tool (D6) |
| source | Sources, grouped per message |
| file | Attachments |
| data | nothing, unless a `data` renderer is given |

The Web Components layer adds no custom element: `bindChat` drives the host's existing `kind-conversation` and `kind-composer`, as the 0.9 example does by hand, and returns `{ update, destroy }`. The other layers can't do it that way, since each needs its own reactivity:

- **Angular:** pass Angular's `Chat` and call `update()` from an `effect` that reads `chat.messages`, `chat.status` and `chat.error`. That is three lines, shown in the Web Components tab.
- **Plain Web Components:** `createChat` notifies through `subscribe`, which `bindChat` uses when it's present.

Solid gets `createChat` because no official Solid binding exists. It's a `ChatState` over a Solid 2 store: `snapshot` is `structuredClone`, since a store proxy can't be cloned, and `replaceMessage` writes by index. This is the risk §7 names.

Guard change: each layer's `ai-chat` render file composes Kind components only, so it neither calls `createParts` nor wraps a UI SDK component.

- `check-ui-sdk-usage.mjs` gains a named list of composition files, which are exempt from the `createParts` rule but still under every forbidden pattern (no keys, focus, ARIA or scrolling by hand).
- These files may import `ai` types and `@kind-ui/agent-ui/adapters/ai-sdk`.
- Only Solid's and Web's may import `ai` at runtime, for `AbstractChat`. The registry item lists `ai` in its `dependencies` for those two.

### D3. Typed generics

Everything is generic over the chat's message type, so a host writes its types once, on the AI SDK side:

```ts
const tools = { read_file, run_command, delete_branch };
type ChatMessage = UIMessage<unknown, UIDataTypes, InferUITools<typeof tools>>;
const chat = useChat<ChatMessage>({ … });
```

- `ChatLike<UI>`, `createChatView<UI>`, `ChatConversation<UI>` and `defineToolRenderers<UI>` all take `UI extends UIMessage`.
- `ToolsOf<UI>` reads the `TOOLS` argument back from `UI`, so a renderer for `read_file` gets `input: InferToolInput<typeof read_file>` and `output: InferToolOutput<…>`, partial while the input streams.
- A misspelled tool name in `tools` is a type error.
- Framework syntax:
  - React and Solid use generic function components.
  - Vue uses `defineComponent(<UI extends UIMessage>(props) => …, { props })`, Vue 3.3's generic form.
  - Svelte uses `generics="UI extends UIMessage"`.
  - Web's `bindChat` is generic over its `chat` argument.

The neutral `ToolCall` becomes `ToolCall<Input = unknown, Output = unknown>`. The defaults keep every 0.9 use compiling, and the adapter fills the type arguments from `ToolsOf<UI>`. `types/` still imports nothing.

### D4. Approvals onto Confirmation's outcome vocabulary

**Mapping.** The AI SDK part's `state` and `approval` fields map onto 0.9's `Approval` like this. The "Shows" column is Confirmation's outcome through `approvalLabel` and `approvalMark`.

| AI SDK | `Approval.state` | `decision` | Shows |
| --- | --- | --- | --- |
| `approval-requested`, not `isAutomatic` | `requested` | none | Approve, Deny, and Always allow when the policy offers a scope |
| `approval-requested`, `isAutomatic` | `auto` | none | nothing until the decision arrives |
| `approval-requested`, the binding's call in flight | `submitting` | none | "Sending" (Confirmation's own pending lock, from the promise `approve` returns) |
| `approval-requested`, past `expiresAt` | `expired` | none | "Expired" |
| `approval-responded`, `output-available` or `output-error` with `approved: true` | `responded`, or `auto` when `isAutomatic` | `{ approved: true }`, plus `always`/`scope` from a rule (below) | "Approved", "Approved automatically" or "Always allowed `run_tests` in this chat" |
| `approval-responded` or `output-denied` with `approved: false` | `responded`, or `auto` | `{ approved: false, reason }` | "Denied: reason" or "Denied automatically" |
| the expiry response the binding sent (below) | `expired` | `{ approved: false, reason: "Expired" }` | "Expired" |

- **`requestReason`:** a policy's `user-approval` reason ("Writes outside the project") is the approver's context. It becomes a new `Approval.requestReason`, which Confirmation shows above the choices where `riskText` sits. A `riskText` the host sets wins.
- **Request generations:** the AI SDK has none, so `generation` stays `0` (as in 0.9).
- **`signature`:** checked by the AI SDK on the server when `experimental_toolApprovalSecret` is set. The client never reads it, and the docs recommend setting the secret.
- **`descriptor`:** carries no authority and is ignored.

**Policy** (`approvals` on the chat view):

```ts
const approvals = createApprovalRules({
  storage: sessionStorage,     // any { getItem, setItem }; omit to keep rules in memory
  scopes: { chat: "in this chat", session: "this session" },
  expiresAt: (call, message) => …, // ISO 8601 or undefined; when a request stops being answerable
  onExpire: "deny",            // or "keep": show Expired, send nothing
});
```

- **Always allow:** shows on a tool's Confirmation only for tools the server allows to be always-allowed (`always` in the renderer, D6), never for `risk: "danger"`.
- **Scope:** pressing Always allow records a rule `{ tool, scope, expiresAt? }` in `approvals` and approves the call. `scope` keys the rule by chat id (`chat`) or the storage's lifetime (`session`).
- **Sending rules:** rules travel to the server in the request body through the transport's `body`.
- **Server side:** `toolApprovalWithRules(rules, policy)` returns a `ToolApprovalConfiguration`, so the server never asks again. It auto-approves (reason `"Always allowed in this chat"`) only where the server's own `policy` returns `user-approval` *and* lists the tool in `alwaysAllowable`. It never turns a `denied` into `approved`, and it never trusts a rule for a tool the server didn't offer.
- **Recording the decision:** the AI SDK decision has no `always` flag, so the client view keeps the ids it approved under a rule and sets `decision.always` and `scope` on them. The outcome then reads "Always allowed `run_tests` in this chat" after a reload too, while the rule lives.
- **Expiry:** the AI SDK has none.
  - `expiresAt` is the host's: from `toolMetadata`, message metadata or a fixed TTL from when the request was first seen.
  - Confirmation counts it down ("Decide in 4 min", 0.9's countdown).
  - Past it, with `onExpire: "deny"` (default), the view sends `{ approved: false, reason: "Expired" }` once, so the run doesn't hang, and the outcome reads "Expired", not "Denied".
  - A rule's own `expiresAt` drops it from storage when reached.
- **Revoking:** `approvals.revoke(tool, scope?)` and `approvals.rules()` exist for a settings screen. Approval Mode isn't wired to rules in this phase.

**Errors.** If the follow-up request after a decision fails, the decision stays "Approved". The message shows its error with Retry, which continues the turn (D2), so the person isn't asked again.

### D5. Streaming and error states

Every state comes from the AI SDK's own fields. The binding invents none.

| AI SDK | Shows |
| --- | --- |
| `status: "submitted"` | the user's message, the composer pending; the assistant row appears with its first chunk |
| `status: "streaming"` | the last message `streaming`; text parts stream in Markdown, reasoning `running`, tool input "Partial" while `input-streaming` |
| `status: "ready"` after `stop()` | the last assistant message `aborted` ("Stopped") |
| `status: "error"` | the last message `error` with `error.message`, Retry (D2) |
| tool `output-error` | Tool `error` with `errorText` |
| tool output `preliminary` | Tool "Preliminary" |
| `providerExecuted` | Tool as usual; it never offers approval (the AI SDK doesn't ask) |
| unknown part type | `data`, rendered only through a `data` renderer |

The streaming UX checklist in `AGENTS.md` applies as it does to Conversation and Tool:

- **Live edge:** the binding adds no element between the rows and their content.
- **Pop-in:** rows mount once, keyed by message id.
- **Layout shift:** a tool's approval swaps choices and outcome in one row.

### D6. The tool renderer registry

```tsx
const tools = defineToolRenderers<ChatMessage>()({
  read_file: { heading: ({ input, status }) => `${status === "complete" ? "Read" : "Reading"} \`${input.path}\`` },
  run_command: terminalTool({ command: (input) => input.command, output: (output) => output.stdout, exitCode: (output) => output.code }),
  apply_patch: diffTool({ patch: (input) => input.patch, always: false }),
  get_weather: { output: ({ output }) => <WeatherCard {...output} /> },
});
```

A renderer is an object, and every key is optional. Without a renderer, a tool renders as a Tool with JSON input and output, as in 0.9.

| Key | Effect |
| --- | --- |
| `heading` | Tool's `heading`: a string or a function of typed `{ input, status }` |
| `output` | replaces Tool's output body with the host's node; Tool keeps its header, input, approval and status |
| `render` | replaces the whole Tool with the host's node, given typed `{ call, input, output, status, approval, approve, deny }` |
| `risk`, `riskText` | passed to the approval (Confirmation's `risk: "danger"`) |
| `always` | `true` offers Always allow for this tool (D4), with `alwaysTarget` defaulting to the tool name |
| `hidden` | the call isn't shown (internal tools) |

Node types are the layer's own:

| Layer | Node type |
| --- | --- |
| React | `ReactNode` |
| Vue | a render function or component |
| Svelte | a `Snippet` |
| Solid | `JSX.Element` |
| Web | `(props) => Node` |

`defineToolRenderers` lives in each layer's `ai-chat` item and shares its prop types from the adapter (`ToolRendererProps<UI, Name>`).

Two presets map a tool's typed fields onto components that already own a tool's outcome. They ship because those components already render approvals and results (Wave 7 layers 3 and 7). A preset for every component would be catalog-filling.

| Preset | Component | Maps |
| --- | --- | --- |
| `terminalTool` | Terminal | `command`, `output`, `exitCode`; the approval becomes Terminal's "Run `cmd`?" |
| `diffTool` | Diff | `patch` or `before`/`after`, `path`; Keep and Undo stay the host's |

`data-*` parts get the same registry under `data` (`data: { weather: … }`), typed from the `DATA_PARTS` argument.

### D7. Testing without a model

Everything runs on fixtures. There are no live models, no keys and no timing sleeps (AGENTS.md Conventions).

- **Unit (core):** `node --test` drives a real `AbstractChat` with a `ChatState` over plain arrays. Its transport is `new DirectChatTransport({ agent: new ToolLoopAgent({ model, tools, toolApproval }) })`, where `model` is `MockLanguageModelV4` from `ai/test` and its stream is built with `convertArrayToReadableStream`. This runs the AI SDK's real approval flow, including `toolApproval` statuses, `isAutomatic`, denial and `output-error`, so the mapping is tested against what the SDK emits rather than hand-written parts.
- **Mapping coverage:** a table test runs every row of D4 and D5, including `stop()`, a failed continuation (`sendMessage()` is called, `regenerate` isn't), expiry with `onExpire: "deny"` and `"keep"`, and cache identity: a chunk on the last message keeps every earlier `Message` object and gives the last one a new object, with React's, Vue's, Svelte's and an Angular-like identity `snapshot`.
- **Types:**
  - `tests/types/with-ai` checks the typed renderers. A wrong tool name, a wrong input field and an output used as input must each fail, through `@ts-expect-error`.
  - `tests/types/no-ai` keeps compiling.
- **Browser:**
  - Each layer's fixture gains an `ai-chat` case on the same `DirectChatTransport` and mock model, scripted by query string.
  - `tests/browser/wave-6/ai-chat.spec.ts` sends, streams, stops, retries, approves, denies, always-allows and expires (with a fixed clock), on every layer.
  - `parity.spec.ts` and `hydration.spec.ts` list the case.
  - Budgets: a streamed chunk among 10 and 500 messages renders only the last row's parts.
- **Docs:** the guides' previews keep their in-browser scripted model (`apps/docs/examples/guides/demo-server.ts`), now through `DirectChatTransport`, so every live example runs the code it shows.

### D8. Docs

Per the docs rules, each task has one page with framework tabs, and live examples run the code they show.

| Page | Change |
| --- | --- |
| `guides/ai-sdk-chat.mdx` | rewritten on `ChatConversation` and `ChatComposer`; its examples shrink to the binding. |
| `guides/tool-approvals.mdx` | rewritten on `toolApproval` (not the deprecated `needsApproval`), the policy and `toolApprovalWithRules`. |
| `guides/tool-renderers.mdx` | new: the registry, typing, both presets. |
| `adapters/ai-sdk.mdx` | the API reference: `createChatView`, `ChatLike`, the mapping tables above; `fromUIMessages` stays, documented as the low-level path. |
| `agents.mdx` | links UI SDK's AI SDK recipe for giving a model `snapshot`, `act` and `query` (direction feature 5). |

Each guide has five tabs, matching the site: React, Vue, Svelte, Solid and Web Components. The Web Components tab has an Angular block.

## 4. API compatibility

Everything is additive except one change:

- **`ai` peer range:** narrows from `^7.0.0` to `>=7.0.173 <8`, since the adapter reads 7.0.173's fields.
- **Kept:** `fromUIMessages`, `fromUIMessagePart`, `fromChatStatus` and `toApprovalResponse`.
- **Generics:** `ToolCall` gains defaulted type parameters.
- **New field:** `Approval` gains `requestReason`.

Release: one changeset per task, minor bumps, as 0.10.

## 5. Scope

In:

- features 1 to 3;
- the `ai-chat` item in five layers;
- `createApprovalRules` and `toolApprovalWithRules`;
- the Terminal and Diff presets;
- the four docs pages.

Out:

- **New components, primitives, tokens or stylesheets:** a gap found while binding is reported as a component gap.
- **Approval Mode driving rules:** later, once rules have a user.
- **`useCompletion` and `useObject`.**
- **Resumable streams** (`resume`, `WorkflowChatTransport`): phase 6.
- **The experimental queue and steering parts:** Composer's 0.9 queue stays the host's.

## 6. Quality bar

- Every row of D4 and D5 is tested on every layer (D7).
- `npm run check` passes once before each push.
- Light and dark screenshots of each guide's example at 1280 and 390 px.
- Keyboard pass on the approval, Always allow and Retry. Focus rings show only for keyboard, as everywhere.
- Size: the adapter entry stays under its `size-budget.json` line (raised once in Task 1, with the measured number).
- The guides' examples are the code a host copies: no `switch` on part types, no `fromUIMessages`, no hand-wired handlers.

## 7. Risks

- **AI SDK churn.**
  - 7.0.x ships patches almost daily, and 7.0 renamed several things (`needsApproval` to `toolApproval`, Vue's `Chat` to `useChat`, `fullStream` to `stream`).
  - Mitigation: the exact dev pin, the narrow peer range, reading only documented fields, and D1's compile against the newest 7.x. An AI SDK 8 is a new range and a new spec.
- **Solid support.**
  - There's no official binding, so `createChat` is ours and depends on `AbstractChat` and `ChatState`, which AI SDK documents but doesn't promise to keep.
  - Solid 2 stores are proxies, so `snapshot` must clone without `structuredClone` failing on a proxy. Task 2 tests `unwrap` and then cloning.
  - If `AbstractChat` changes, Solid and Web break first. The D1 check catches it at compile time, and the browser case at run time.
- **Vue's two shapes.** `useChat()` returns refs and the deprecated `Chat` returns plain getters. The Vue layer takes both through `toValue`, and drops `Chat` when AI SDK removes it.
- **Message identity.** The `WeakMap` cache assumes a message before the last never changes in place.
  - In `ai@7.0.173`, `AbstractChat` only writes the in-flight response's message (`replaceMessage(index, response.state.message)`), and that message is always the last, so D2 maps it on every read.
  - Svelte's `$state` array keeps a deep proxy per index, so the test asserts on every layer that an earlier message keeps its `Message` object while the last one streams.
  - Regenerating or editing an earlier message (`regenerate({ messageId })`, `sendMessage({ messageId })`) truncates the list first, so the edited message becomes the last.
- **Approval rules on the client.** A rule is a person's own decision, sent the same way `addToolApprovalResponse` is. `toolApprovalWithRules` only narrows what the server already allows, so a forged rule can't approve what the server wouldn't ask a person about.
- **Workflow SDK limits (phase 6).** Hobby includes 50,000 workflow events a month and 1 GB written, with no data retention. A run is capped at 25,000 events and 10,000 steps. Phase 6's fixtures must run on a local world, not Vercel, so tests cost nothing. Its spec checks the limits again first.

## 8. Later phases

- **Phase 4: auto-wired metadata.**
  - Usage reaches the client only through message metadata (the `messageMetadata` callback; the `finish` chunk has no usage). The phase ships a server helper that writes `LanguageModelUsage` (nested `inputTokenDetails` and `outputTokenDetails` in 7) into metadata, plus a binding that feeds Context Meter.
  - Model Selector's cost hint reads a model list the host provides.
  - Reasoning already binds in phase 1. The phase adds reasoning token counts.
- **Phase 5: dropped.** UI SDK's docs already show `createAgent`'s tools through the AI SDK (`agentTools`, `onToolCall`, `addToolOutput`). A package would save about 15 lines, so `agents.mdx` links the recipe instead (D8).
- **Phase 6: Workflow SDK durable runs.**
  - `WorkflowAgent` and `WorkflowChatTransport` from `@ai-sdk/workflow` resume a chat after a refresh. Approvals already survive suspension in the SDK.
  - The phase binds Step Group and Checkpoint to a run's steps, and shows a `createHook` or `createWebhook` pause as a Confirmation that survives refresh, with expiry from D4.
  - `sleep` shows a waiting state.
  - It gets its own spec after the limits check in §7.
