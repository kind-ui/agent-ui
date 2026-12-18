---
"@kind-ui/agent-ui": minor
---

A virtualized Conversation keeps the reader's place:

- The row holding focus, the last row (the one that streams) and Conversation Search's current match stay rendered wherever the view is, so focus no longer drops to the page when its row scrolls away.
- `controller.position()` returns where the reader is (`{ key, offset, atEnd }`: the first message in view by its `rowKey`, how far into it, and whether they were at the end), and `controller.restore(position)` brings them back before the next paint, or to the end, following, when it's `atEnd` or its message is gone.
- `positionKey` and `positions` do it for you: pass a `Map` and a key per conversation, like a chat's id. When the key changes, the old position is saved and the new one restored (or the end for a conversation with none), a conversation that mounts with a saved position opens there, and one that unmounts saves it.
