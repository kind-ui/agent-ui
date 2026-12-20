# AI SDK

`@kind-ui/agent-ui/adapters/ai-sdk` turns the AI SDK's `UIMessage`s into the `Message`, `Part`, `Step` and `Approval` types the components render. It imports only types from `ai`, so it works with `@ai-sdk/react`, `@ai-sdk/vue` and `@ai-sdk/svelte` alike.

```bash
npm install ai @ai-sdk/react
```

## The chat page

The `ai-sdk-chat` item renders a whole AI SDK chat: `npx shadcn@latest add @kind-ui/ai-sdk-chat` (`-vue`, `-svelte`, `-solid`, `-web` for the other layers) brings Conversation, Message, Markdown, Reasoning, Tool, Terminal, Diff, Sources, Attachments and Composer with it.

```tsx
"use client";
import { useChat } from "@ai-sdk/react";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { ChatComposer, ChatConversation } from "@/components/ui/ai-sdk-chat";

const tools = { delete_branch: { heading: "Delete a branch" } };

export default function Chat() {
  const chat = useChat({ sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses });
  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col gap-4 p-4">
      <ChatConversation chat={chat} tools={tools} aria-label="Chat" emptyTitle="Ask anything" className="min-h-0 flex-1" />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Ask anything" />
    </main>
  );
}
```

- Pass the framework's chat as is: `useChat()` in React and Vue, `new Chat()` from `@ai-sdk/svelte` in Svelte, `createChat()` from the item in Solid. Web Components call `bindChat(createChat(), { conversation, composer })` on a `kind-conversation` and `kind-composer` they wrote; in Angular pass `@ai-sdk/angular`'s `Chat` and call the binding's `update()` from an `effect` that reads `chat.messages`, `chat.status` and `chat.error`.
- Both components share one view per chat, so Stop marks the answer the conversation shows "Stopped".
- Long chats: `ChatConversation` renders only the messages in view, so give it a bounded height (a flex child with `min-h-0`, or a fixed height). `virtualize={false}` renders every message. Web Components write `virtualize` on the `kind-conversation` for the same; `bindChat` draws only the rows its virtualizer places. It keeps the reader's place per `chat.id` for the tab's life (`positionKey={false}` always opens at the end) and opens Conversation Search on `mod+f` over every message (`search={false}` leaves it to the browser). Don't add a virtualizer, scroll memory or find of your own.
- `ChatComposer`'s children replace its default prompt, attachments, Attach, Send and Stop. `ChatMessageParts` renders one message's parts with `useChatView(chat).actions` (React, Vue, Solid) when you lay out messages yourself.
- Don't map parts with a `switch` or wire `onSubmit`/`onStop`/`onRetry`/`onApprove` by hand: the item does.
- Queue and steering: make the chat with `experimental_queue: true` and pass `<ChatComposer queue />` (Web: `bindChat(chat, { queue: true })`). Messages sent mid-turn wait in a Queue docked in the composer with Send now, Edit and Remove, all the AI SDK's; don't keep a queue of your own. Add `steer={(text, { id }) => fetch("/api/chat/steer", …)}` for Steer and Stop and send: the route hands `text` to the running turn's `experimental_createSteering()` object (kept by chat id) with `steering.steer(text, { id })`, or `HarnessAgent`'s `experimental_steer` (then resolve `{ type: "accepted" }`, not `"delivered"`: a harness reads a steer at its next model step and streams no `steering-message` part, so the steer reads Steering until that step starts, and Not sent with Retry when the turn ends first). `WorkflowAgent` can't steer. The queue is in memory. While a turn waits on an approval, `ChatComposer` queues with `queue` and waits for the answer without it.
- Many chats: `useChatThreads({ store, chat: ({ id, messages }) => new Chat({ id, messages }) })` (Vue: `useChat({ id, messages })`; Solid and Web: `createChat`; Web draws with `bindThreads(createThreads(…), { list, conversation, composer })`) and `<ChatThreads threads={threads} />`. `store` is `{ list, load, rename?, remove?, search? }` over your own routes (a file per chat, a database, Upstash `createChatHistory`); save in the chat route's `onFinish`. It keeps a chat per opened thread, so a turn keeps running when the person switches, and each row shows Running, Waiting for approval, Needs input, Failed or Done. Pass `threads.chat` to the conversation and composer (React: `useChat({ chat: threads.chat })`), keyed by `threads.value`. Don't keep a chat list or per-thread status of your own.
- Edit, regenerate and versions: `<ChatConversation branches />` (Vue `:branches="true"`; Web `bindChat(chat, { branches: true })`) gives user messages Edit, answers Regenerate, and a "2 of 3" switcher on any message with other versions, through the AI SDK's `sendMessage({ messageId })`, `regenerate({ messageId })` and `setMessages`. Switching is disabled while a turn runs. To keep versions across reloads, pass `createChatBranches(saved)`, start the chat with `[...branches.get().messages]`, and save `branches.snapshot()` in `onFinish`. Don't keep message versions of your own.
- Durable and resumable runs: `const connection = createChatConnection({ stop })`, then `new WorkflowChatTransport({ api, fetch: connection.fetch })` (or `DefaultChatTransport({ fetch: connection.fetch })` with `resume: true`) and `<ChatConversation connection={connection} />` (Web `bindChat(chat, { connection })`). Connection Status shows Reconnecting, Resuming and Offline with Retry, which calls `resumeStream()`. `stop({ chatId, message })` is your stop route, called before `chat.stop()` so the run is cancelled; nothing reconnects after a Stop until the next send. Make one connection per chat, before its transport. Don't track reconnects or write a stop button of your own.

## Tool renderers

`tools` takes a renderer per tool name, typed from the chat's message type. Use the item's `defineToolRenderers<ChatMessage>()(…)` so each renderer reads its tool's own input and output, and a misspelled name is a type error:

```tsx
import { defineToolRenderers, diffTool, terminalTool } from "@/components/ui/ai-sdk-chat";
import { CodeBlock } from "@/components/ui/code-block";

const tools = defineToolRenderers<ChatMessage>()({
  read_file: {
    heading: ({ input, status }) => `${status === "complete" ? "Read" : "Reading"} \`${input.path ?? ""}\``,
    output: ({ input, output }) => output && <CodeBlock aria-label={input.path} code={output.content} language="ts" />,
  },
  run_command: terminalTool({ command: (input) => input.command, output: (output) => output.stdout, exitCode: (output) => output.code }),
  apply_patch: diffTool({ path: (input) => input.path, patch: (input) => input.patch }),
  log_event: { hidden: true },
});
```

- Keys: `heading` (Tool's title in words, code in backticks; partial `input` while it streams), `output` (your node in Tool's output, Tool keeps its header, input and approval), `render` (your node in place of the whole Tool, given `{ call, input, output, status, approval, approve, deny }`), `risk` and `riskText` (the approval's), `always` (offers Always allow) and `hidden`. A tool without one is a Tool.
- `terminalTool` shows the call as a Terminal ("Run `npm test`?" while it waits, "Exit 1" after); `diffTool` puts a Diff of its file inside Tool. Keep and Undo stay yours: render Diff yourself for them.
- `turnChanges(message, renderers)` gives a turn's changed files, one per path, for one Diff or Change Review: pass it the renderers you pass `ChatConversation` (`harnessTools()` included). `DiffFile.lineNumbers: false` hides numbers that don't mean anything, like an edit snippet's.
- Under each finished answer that changed files, `ChatConversation` shows "3 files changed +12 −3" with Review, which opens a Change Review of `turnChanges` under it. `changes={{ onKeep, onUndo }}` (each `(target, message)`) offers Keep and Undo, and the row shows the outcome once your promise resolves; `files(message)` passes your own (a git diff), `onReview(files, message)` opens your own panel, and `changes={false}` turns it off.
- `planTool`, `subagentTool`, `questionTool` and `rowTool` show a call as a Plan, a Subagent (a preliminary `UIMessage` output shows nested), a Question answered through `addToolOutput`, or one line titled by `heading`. A preset whose readers return `undefined` for a whole input falls back to Tool, and a call waiting for approval stays a Tool.
- Coding agents on `HarnessAgent` (Claude Code, Codex, OpenCode, Cursor, GitHub Copilot and the other adapters): spread `harnessTools()` onto `ChatConversation` (Web: into `bindChat`'s options). Built-ins show as Terminal (`bash`), Diff (`edit`, `write`, `create`, `apply_patch`), Plan (todo tools), Subagent (`Agent`, `agent`, `task`), Question (`askUserQuestions`) and titled Tools (reads, searches); its `dynamic` renderers show `fileChange` and `compaction` as one line each. Add your own after, keeping the rest of the spread (it turns branches off): `{...coding} tools={{ ...coding.tools, ...mine }}`. Don't set `always` on a built-in: they follow `permissionMode`. Route: pass `originalMessages: messages` to `toUIMessageStream` beside `onEnd`, or every turn after an approval fails; fx's Codex needs an explicit `model`; after a Stop, park the session only once `session.hasUnfinishedTurn()` is false. A harness refuses to continue a turn under other settings: send the person's model and mode through `createTurnSettings().forRequest(id, messages)` in `prepareSendMessagesRequest`, put your Model Control and Approval Mode in `ChatComposer`'s `controls`, writing with `settings.set`, and pass it the same `settings` (Web: `bindChat`'s options), which shows "Applies to your next message" while a change waits. `dynamic` takes renderers for any dynamic tool by name; a call is matched by its name, then the agent's `nativeToolName`.
- `group` (`true`, or `{ minItems, maxClauses }`) folds each assistant turn's work, everything up to its last tool call, into one Step Group line ("Read `auth.ts`, edited 2 files and ran `npm test`" · "4 min") that folds a second after the turn finishes; the answer after it stays out. A tool's `summary` (`{ live, done, one, many, target? }`) words its calls; the presets set theirs. The time is from `metadata.createdAt` and `finishedAt`; without them there's none. `summarizeTurn(message, { status })` gives the same summary (status, items, steps, `needsYou`, `durationSeconds`, `usage`, `cost`) for any `UIMessage`, and each view message carries it as `summary`.
- Route usage: `messageMetadata: usageMetadata({ prices })` from `@kind-ui/agent-ui/adapters/ai-sdk/usage` writes `createdAt`, each step's `usage` (the context fill), each request's total and `cost` under `runs` (kept across an approval's continuation) and `finishedAt`. `prices` is per token by model id (`pricesFromGateway(models)` from `gateway.getAvailableModels()`); `price(part)` returns a step's cost and wins; without either there's no cost. `view.usage(chat)` reads `{ context, thread, cost?, currency }`. With `contextSize` (the window of the model your control has chosen), `ChatComposer`'s Context Meter fills from `context` and lists `thread` and `cost`; `ChatConversation usage` (on with `harnessTools()`) shows "12.3K tokens · $0.04" under each answer; `useChatThreads` rows carry `usage` and `cost`.
- Nodes are the layer's: React and Solid elements, a Vue render function's result (`h(…)`), a Svelte snippet taking the props, or a DOM node for Web Components.
- `data={{ weather: ({ data }) => … }}` renders `data-weather` parts, typed from the message's data parts; other data parts render nothing.

Underneath, the item runs `createChatView`, which you can use directly:

- `createChatView({ tools })` makes one view per chat. `tools` gives a tool a `heading` (a string or `({ status, input }) => string`, code in backticks) or `hidden: true`; without a heading a call takes its AI SDK `title`.
- `view.read(chat)` maps the chat on every render: the last message gets the chat's status and error, earlier messages keep their objects, and a stopped message reads `aborted` ("Stopped") until the next send.
- `view.actions(chat, { queue, steer })`: `submit` returns `sendMessage`'s promise, so the composer stays pending until the answer ends; with `queue` it settles at once. `removeQueued`, `sendQueuedNow` and `editQueued` call the AI SDK's `experimental_*` queue; `steer` and `stopAndSend` send mid-turn, and `resend` sends a steer that wasn't delivered. `view.read(chat).queued` is the queue as Queue's items. `view.waiting(chat)` says the turn waits on an approval or a tool's output. `retry(messageId)` continues a turn that failed after an approval or tool output (`sendMessage()`) and regenerates anything else. `approve`, `deny` and `alwaysAllow` call `addToolApprovalResponse`. `answer(toolCallId, output)` and `answerError(toolCallId, errorText)` answer a client tool (no `execute`) through `addToolOutput`; renderers get them as `answer(output)` and `answerError(errorText)`.
- A `steering-message` part (AI SDK 7.1 steering) splits its answer: the text before keeps the message's id, the steer is a user message `<id>:steer:<steer id>`, the rest `<id>:after:<steer id>`.
- Approvals: pass `approvals={createApprovalRules()}` and `tools={{ name: { always: true } }}` to `ChatConversation` to offer Always allow on a tool, and send `approvals.rules()` in the transport's `body` (`new DefaultChatTransport({ body: () => ({ approvalRules: approvals.rules() }) })`). The route wraps its `toolApproval` policy in `toolApprovalWithRules(approvalRules, policy, { alwaysAllowable, chatId: id })`, which only approves calls the policy would ask about for tools in `alwaysAllowable`. An Always allow decision reads from the approval's reason ("Always allowed in this chat"), so it survives a reload. Don't set `always` on provider-executed tools (a coding agent's built-ins): `toolApproval` never sees them, and development warns. `createApprovalRules({ expiresAt, onExpire })` adds request deadlines, timed in the page: past one, `"deny"` (the default) sends one denial with the reason "Expired". A policy's `user-approval` reason shows above Confirmation's choices.
- `sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses` sends the chat back once every waiting tool call has a decision, so an approved tool runs and the model goes on.
- The view takes any chat with `id`, `messages`, `status`, `error`, `sendMessage`, `regenerate`, `stop`, `addToolApprovalResponse` and optionally `addToolOutput` (`ChatLike`): `useChat()` in React, Svelte's and Angular's `Chat`, or Vue's `useChat()` refs read into one object. Keep `ai` and `@ai-sdk/*` on one version (`npm ls ai` lists one). In Svelte, an in-process transport like `DirectChatTransport` needs `$state.snapshot(options.messages)`.
- Type it with `createChatView<ChatMessage>()`, where `type ChatMessage = UIMessage<unknown, UIDataTypes, InferUITools<typeof tools>>`: unknown tool names are type errors, and checking `call.name` narrows `call.input.value` and `call.output?.value`.
- `fromUIMessages(messages, { status, error }, { toolTitles })` is the low-level mapping when you don't want a view.

## The server route

A tool the route's `toolApproval` sends to `"user-approval"` stops and waits for a person before `execute` runs (tool-level `needsApproval` is deprecated in AI SDK 7):

```ts
import { convertToModelMessages, stepCountIs, streamText, tool, type UIMessage } from "ai";
import { z } from "zod";

const tools = {
  get_weather: tool({
    description: "Get the weather in a city",
    inputSchema: z.object({ city: z.string() }),
    execute: async ({ city }) => ({ city, temperature: 18 }),
  }),
  delete_branch: tool({
    description: "Delete a git branch",
    inputSchema: z.object({ branch: z.string() }),
    execute: async ({ branch }) => ({ deleted: branch }),
  }),
};

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();
  const result = streamText({
    model: "openai/gpt-5", // through the AI Gateway (AI_GATEWAY_API_KEY), or any AI SDK provider's model
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    toolApproval: { delete_branch: { type: "user-approval", reason: "Deletes the branch on the remote" } },
    stopWhen: stepCountIs(5),
  });
  return result.toUIMessageStreamResponse();
}
```

To try the approval flow without a key, pass a mock model from `ai/test` (`MockLanguageModelV4` for `ai` 7; read its `.d.ts` for the stream parts it takes) that streams a `tool-call` to `delete_branch`. Swap in a real model before you ship.

After an approval, the model's follow-up streams into the same assistant message, after the Tool.

## Parts

| `UIMessage` part | `Part` | Render with |
| --- | --- | --- |
| `text` | `{ type: "text", text, state: "streaming" \| "done" }` | `Markdown` with `streaming={part.state === "streaming"}` |
| `reasoning` | `{ type: "reasoning", text, state }` | `Reasoning` with `status={part.state === "streaming" ? "running" : "complete"}` and `text` |
| `tool-<name>`, `dynamic-tool` | `{ type: "step", step: { kind: "tool", status, call, error? } }` | `Tool` with `call` and `error` |
| `file` | `{ type: "file", name, mediaType, url }` | your own link or image, or `Attachments` |
| `source-url`, `source-document` | `{ type: "source", source }` | collect them into `Sources` |
| `data-<name>` | `{ type: "data", name, data }` | your own component |
| `step-start` | dropped | |
| anything else | `{ type: "data", name: <part type>, data: <part> }` | |

Each part's `id` is `<messageId>:<index>`, except a tool step, which keeps its `toolCallId`. Key rendered parts by `part.id`.

## Tool states

| AI SDK state | Step `status` | `call` |
| --- | --- | --- |
| `input-streaming` | `running` | `input.state: "streaming"` |
| `input-available` | `running` | `input.state: "ready"` |
| `approval-requested` | `awaiting-input` | `approval.state: "requested"` |
| `approval-responded` | `running` | `approval.state: "responded"`, with its `decision` |
| `output-available` | `complete` | `output.state: "available"`, or `"preliminary"` while `preliminary` |
| `output-error` | `error` | `outcome: "error"`, and the step's `error.message` |
| `output-denied` | `cancelled` | `outcome: "denied"` |

An unknown state becomes a `data` part, never a guessed status. Mapped approvals have `generation: 0`; an automatic approval maps to `approval.state: "auto"`, and a policy's `requestReason` to `approval.requestReason`.

## Reasoning, plans and other parts

```tsx
import { Reasoning } from "@/components/ui/reasoning";

if (part.type === "reasoning") {
  return <Reasoning key={part.id} status={part.state === "streaming" ? "running" : "complete"} text={part.text} />;
}
```

Reasoning streams its thoughts open while `running`, then collapses to "Thought" (or "Thought for N s" with `durationSeconds`). For a plan the model writes through a tool, read the tool's `call.input.value` into `Plan items` (`{ id, title, status }` each, keeping only items that arrived whole), and render the latest call's items in the first call's place so the plan stays put. Group many steps under one summary with `ChainOfThought`.

## Other exports

| Export | Does |
| --- | --- |
| `fromUIMessages(messages, { status, error }?, { toolTitles }?)` | Maps a list once; the last message gets the chat's status and error |
| `fromUIMessagePart(part, { messageId, index })` | Maps one part; `null` only for `step-start` |
| `fromChatStatus(status)` | Deprecated: `fromUIMessages` applies the chat's status itself |
| `toApprovalResponse(approval, { approved, reason? })` | `{ id, approved, reason? }` for `addToolApprovalResponse` |
