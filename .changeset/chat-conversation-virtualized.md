---
"@kind-ui/agent-ui": minor
---

`ChatConversation` renders only the messages in view, in every layer, so a chat of 1,000 messages mounts and scrolls as one of 50 does (122 conversation DOM nodes at both sizes, against 12,642 at 1,000 before). Rows start at an estimate by kind (a person's message, a folded turn, an answer) and are measured as they mount. `virtualize={false}` renders every message, as before. Web Components write `virtualize` on the `kind-conversation`, and `bindChat` then draws only the rows the conversation's virtualizer places; without the attribute it draws every row, as before.

Conversation gains `estimateRow(index)`, a per-message estimate that wins over `estimateRowHeight`, and a virtualized Conversation's server markup holds its newest rows at their estimates, so a server-rendered chat shows its end before hydration.
