---
"@kind-ui/agent-ui": minor
---

`ChatConversation` keeps the reader's place in each chat and finds any message:

- Switching back to a chat, or mounting it again, returns to where the reader was, or to the end if they were there, before the next paint. Positions are kept per `chat.id` for the tab's life. `positionKey` names the chat; `positionKey={false}` always opens at the end.
- `mod+f` (Cmd+F or Ctrl+F) opens Conversation Search over every message's text, rendered or not, scrolls to a match 900 rows up, and marks the matches beside the scrollbar. An answer is searched once it settles. `search={false}` leaves `mod+f` to the browser; `search={{ shortcut, label }}` changes it.
- Web Components: `bindChat` takes `search` and `positionKey` too, adding a `kind-conversation-search` and a `kind-conversation-marks` to the conversation, and keeps each chat's place on a `kind-conversation` written with `virtualize`.

Conversation's `scrollToIndex` now jumps to a row that isn't rendered, rather than scrolling smoothly to where the row was estimated to be.
