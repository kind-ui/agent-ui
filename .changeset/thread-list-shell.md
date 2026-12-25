---
"@kind-ui/agent-ui": minor
---

Thread List can offer **Undo** after Archive, reorder pinned chats and preview a chat on hover. Pass your Toaster's queue as `toaster` and `onUnarchive` for Undo; a chat in the background that needs approval or input, finishes or fails then raises a toast with **Open**, and without a `toaster` those changes are announced to screen readers. `onReorder` lets a person drag pinned chats, move them with Space and the arrows, or use **Move up** and **Move down**, and `hoverPreview` shows a card with the chat's title, status, time, `summary` and the new `Thread.preview`.
