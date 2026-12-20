---
"@kind-ui/agent-ui": minor
---

Conversation takes `turnStart(index)`: when a message that starts a turn arrives, it rises to the top of the view and the answer streams in below it, then the conversation follows the answer once it passes the fold. `ChatConversation` (and Web's `bindChat`) turns it on for the person's messages; `anchorTurns={false}` follows the end from the start.
