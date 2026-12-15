---
"@kind-ui/agent-ui": minor
---

Add the `ai-sdk-chat` registry item (`ai-sdk-chat`, `ai-sdk-chat-vue`, `ai-sdk-chat-svelte`, `ai-sdk-chat-solid`, `ai-sdk-chat-web`): pass your AI SDK chat and it renders the whole conversation and composer, with Send, Stop, Retry, Approve and Deny wired to it.

- React and Vue take `useChat()`'s return, Svelte takes `new Chat()` from `@ai-sdk/svelte`: `<ChatConversation chat={chat} aria-label="Chat" />` and `<ChatComposer chat={chat} aria-label="Message" />`. `ChatMessageParts` renders one message's parts for your own layout.
- Solid and Web Components get `createChat`, an AI SDK chat built on `AbstractChat`, since the AI SDK ships no package for them. Web Components draw a chat into your `kind-conversation` and `kind-composer` with `bindChat(chat, { conversation, composer })`, which also takes Angular's `Chat` when you call its `update()` from an `effect`.
- Text streams as Markdown, reasoning shows as Reasoning, tool calls as Tool, files as Attachments and sources as Sources. A stopped answer reads "Stopped", Retry continues a turn that failed after an approval, and a streamed chunk renders only the last message.
