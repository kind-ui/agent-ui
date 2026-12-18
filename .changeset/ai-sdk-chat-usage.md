---
"@kind-ui/agent-ui": minor
---

Show usage and cost in the `ai-sdk-chat` defaults, from the metadata `usageMetadata` writes.

- `ChatComposer`'s Context Meter fills from the last step's tokens and lists the chat's tokens and cost in its details. Pass `contextSize` as the window of the model your control has chosen.
- `ChatConversation usage` shows each answer's tokens and cost under it, like "12.3K tokens · $0.04". It's off by default, and `harnessTools()` turns it on.
- `useChatThreads` rows carry each open chat's `usage` and `cost` (`ChatThread`), which Thread List doesn't show.
