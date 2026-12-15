---
"@kind-ui/agent-ui": minor
---

Show durable and resumable runs as they drop and come back. `createChatConnection()` (in `@kind-ui/agent-ui/adapters/ai-sdk/connection`, and each layer's `ai-sdk-chat`) gives your chat's transport a `fetch` to go through: `new WorkflowChatTransport({ fetch: connection.fetch })`, or `DefaultChatTransport` with `resume: true`. Pass the connection to `ChatConversation` (Web Components: `bindChat(chat, { connection })`).

- Connection Status shows **Reconnecting** while the transport reconnects, **Resuming** until the resumed stream answers, and **Offline** with **Retry** once it gives up. The AI SDK and the Workflow SDK still do the reconnecting; Agent UI only watches.
- Retry, on Connection Status or on the dropped message, resumes the stream through the chat's `resumeStream()` instead of asking the model again.
- `createChatConnection({ stop })` calls your stop route with the partial answer when the person presses Stop, before `chat.stop()`, so the run is cancelled rather than only disconnected. After a Stop, nothing reconnects until the next send.
- `useChatView(chat)` gains `connection` (where the stream stands) and `actions.reconnect()`; `ChatViewOptions` takes `connection`, and `ChatLike` takes the chat's optional `resumeStream`.
