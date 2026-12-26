---
"@kind-ui/agent-ui": minor
---

Find your way through a long chat. Conversation's `minimap` draws the whole conversation beside the scrollbar, each turn marked and the part in view shown, and a press or a drag on it moves there; `ConversationMarks` renders it, and `ConversationMinimap` is its part. Step Group's `titleStyle: "time"` titles finished work by how long it took, "Worked for 2 min 5 sec" with "14 steps", and `ChatConversation`'s `group` takes it. `ChatConversation`'s `rewind` puts a checkpoint above each message the person sent, whose Restore takes the chat back to before it through the new `actions.rewind(messageId)` and gives its text back to the composer. Checkpoint takes `restoreText`, which a restore that brings the conversation back puts in the composer beside it.
