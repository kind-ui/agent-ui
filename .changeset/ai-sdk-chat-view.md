---
"@kind-ui/agent-ui": minor
---

Add `createChatView` to `@kind-ui/agent-ui/adapters/ai-sdk`. Pass it the chat your framework's AI SDK package gives you (`useChat()` in React, `Chat` in Svelte and Angular, Vue's `useChat()` refs read into one object) and it maps the messages and wires `submit`, `stop`, `retry`, `approve`, `deny` and `alwaysAllow` to it:

- Retry continues a turn that failed after an approval or a tool's output instead of regenerating it, so the approval stays on screen and nobody is asked again.
- Stop marks the stopped message `aborted`, so Message shows "Stopped" until the next send.
- A streamed chunk maps only the last message; earlier messages keep their objects.
- A tool's `heading` words its calls, `hidden` leaves them out, and a call takes the AI SDK tool part's `title` when nothing else words it.
- Types flow from your `UIMessage` type: a misspelled tool name is a type error, and `call.name` narrows a call's input and output.

`ToolCall` takes optional `Input` and `Output` type parameters, and `Approval` gains `requestReason`, which the adapter fills from the AI SDK's. The optional `ai` peer range is now `>=7.0.173 <8`.
