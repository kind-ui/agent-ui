---
"@kind-ui/agent-ui": minor
---

Keep every version of a message. Pass `branches` to `ChatConversation` (Web Components: `bindChat(chat, { branches: true })`) and each message the person sent gets Edit, each answer Regenerate, and a message with more than one version a "2 of 3" switcher that shows each version with the answers that followed it.

- Edit runs the AI SDK's `sendMessage({ text, messageId })`, keeping the message's files; Regenerate runs `regenerate({ messageId })`; the switcher writes the chosen path with `setMessages` (or `messages` on a `Chat`). The AI SDK stays in charge of the messages: Agent UI only remembers what they replaced.
- Switching is refused while a turn runs, and the switcher is disabled until it ends. Editing or regenerating during a turn stops it first, and messages queued with `experimental_queue` are sent again after the new answer.
- `createChatBranches(saved?)` makes the versions yourself, to save `snapshot()` beside your messages and start the chat from `get().messages` after a reload. It's in `@kind-ui/agent-ui/adapters/ai-sdk/branches`, so a chat without branches doesn't load it.
- `useChatView(chat).actions` gains `edit(messageId, text)`, `regenerate(messageId)` and `switchBranch(messageId, index)`, and `messageText(message)` gives Message's `text`.
- Message: `branchDisabled` turns the switcher off while keeping its place, and a user message's switcher reads "Versions", "Previous version" and "Next version".
