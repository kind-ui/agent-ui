---
"@kind-ui/agent-ui": minor
---

The turn rail from `turnMarks` is now a short, centered stack of ticks at the conversation's edge rather than a full-height column. The current turn's tick is wider and brighter, ticks widen near the pointer, and a long thread shows a window of ticks around the current turn. Hover or focus a tick, or a turn in the Conversation minimap, to preview its first line, an excerpt and when it was sent, then press Enter or click to jump. `turnPreview` can return a `time`, and `ChatConversation` fills it in from each message's `createdAt`. New tokens set the ticks' size, spacing and colors. Use `FollowMinimap` with a host-owned scroller and supply your own turn positions and previews.
