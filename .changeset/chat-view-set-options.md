---
"@kind-ui/agent-ui": minor
---

Add `setOptions` to the chat view from `createChatView`. It takes new `tools` and keeps what the view remembers, such as a stopped message. Every layer's `ai-sdk-chat` components now keep one view per chat and hand it new options, so an inline `tools` object no longer resets the chat's view.
