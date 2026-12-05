# AI SDK

`@kind-ui/agent-ui/adapters/ai-sdk` turns the AI SDK's `UIMessage`s into the `Message`, `Part`, `Step` and `Approval` types the components render. It imports only types from `ai`, so it works with `@ai-sdk/react`, `@ai-sdk/vue` and `@ai-sdk/svelte` alike.

```bash
npm install ai @ai-sdk/react
```

## The chat page

A chat with tool calls and approvals. Add `@kind-ui/conversation @kind-ui/message @kind-ui/markdown @kind-ui/composer @kind-ui/tool` first ([install.md](install.md)).

```tsx
"use client";
import { useChat } from "@ai-sdk/react";
import { createChatView, type ChatViewPart } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { useState } from "react";
import { Composer, ComposerInput, ComposerStop, ComposerSubmit } from "@/components/ui/composer";
import {
  Conversation,
  ConversationContent,
  ConversationJump,
  ConversationRow,
  ConversationViewport,
} from "@/components/ui/conversation";
import { Markdown } from "@/components/ui/markdown";
import { Message, MessageContent, MessageOutcome } from "@/components/ui/message";
import { Tool } from "@/components/ui/tool";

export default function Chat() {
  const chat = useChat({ sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses });
  const [view] = useState(() => createChatView({ tools: { delete_branch: { heading: "Delete a branch" } } }));
  const { messages, running } = view.read(chat);
  const { submit, stop, retry, approve, deny } = view.actions(chat);

  const renderPart = (part: ChatViewPart) => {
    if (part.type === "text") {
      return <Markdown key={part.id} source={part.text} streaming={part.state === "streaming"} />;
    }
    if (part.type === "step" && part.step.kind === "tool") {
      const { call, error } = part.step;
      const approval = call.approval;
      return (
        <Tool
          key={part.id}
          call={call}
          error={error}
          approvalReason
          onApprove={(decision) => approval && approve(approval, decision)}
          onDeny={(decision) => approval && deny(approval, decision)}
        />
      );
    }
    return null;
  };

  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col gap-4 p-4">
      <Conversation aria-label="Chat" messageCount={messages.length} className="min-h-0 flex-1">
        <ConversationViewport>
          <ConversationContent>
            {messages.map((message, index) => (
              <ConversationRow key={message.id} value={message.id} index={index}>
                <Message
                  aria-label={message.role === "user" ? "Your message" : "Assistant message"}
                  messageRole={message.role}
                  status={message.status}
                  error={message.error?.message}
                  onRetry={() => retry(message.id)}
                >
                  <MessageContent>{message.parts.map(renderPart)}</MessageContent>
                  <MessageOutcome />
                </Message>
              </ConversationRow>
            ))}
          </ConversationContent>
        </ConversationViewport>
        <ConversationJump />
      </Conversation>
      <Composer aria-label="Message" running={running} onSubmit={submit} onStop={stop}>
        <ComposerInput aria-label="Prompt" placeholder="Ask anything" />
        <ComposerSubmit />
        <ComposerStop />
      </Composer>
    </main>
  );
}
```

- `createChatView({ tools })` makes one view per chat. `tools` gives a tool a `heading` (a string or `({ status, input }) => string`, code in backticks) or `hidden: true`; without a heading a call takes its AI SDK `title`. `toolTitles` still works, as in `fromUIMessages`.
- `view.read(chat)` maps the chat on every render: the last message gets the chat's status and error, earlier messages keep their objects, and a stopped message reads `aborted` ("Stopped") until the next send.
- `view.actions(chat)`: `submit` returns `sendMessage`'s promise, so the composer stays pending until the answer ends. `retry(messageId)` continues a turn that failed after an approval or tool output (`sendMessage()`) and regenerates anything else. `approve`, `deny` and `alwaysAllow` call `addToolApprovalResponse`.
- `sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses` sends the chat back once every waiting tool call has a decision, so an approved tool runs and the model goes on.
- The view takes any chat with `id`, `messages`, `status`, `error`, `sendMessage`, `regenerate`, `stop` and `addToolApprovalResponse` (`ChatLike`): `useChat()` in React, Svelte's and Angular's `Chat`, or Vue's `useChat()` refs read into one object.
- Type it with `createChatView<ChatMessage>()`, where `type ChatMessage = UIMessage<unknown, UIDataTypes, InferUITools<typeof tools>>`: unknown tool names are type errors, and checking `call.name` narrows `call.input.value` and `call.output?.value`.
- `fromUIMessages(messages, { status, error }, { toolTitles })` is the low-level mapping when you don't want a view.

## The server route

A tool with `needsApproval: true` stops and waits for a person before `execute` runs:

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
    needsApproval: true,
    execute: async ({ branch }) => ({ deleted: branch }),
  }),
};

export async function POST(request: Request) {
  const { messages }: { messages: UIMessage[] } = await request.json();
  const result = streamText({
    model: "openai/gpt-5", // through the AI Gateway (AI_GATEWAY_API_KEY), or any AI SDK provider's model
    messages: await convertToModelMessages(messages, { tools }),
    tools,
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
| `fromChatStatus(status)` | `submitted`, `streaming`, `ready`, `error` to `submitted`, `streaming`, `complete`, `error` |
| `toApprovalResponse(approval, { approved, reason? })` | `{ id, approved, reason? }` for `addToolApprovalResponse` |
