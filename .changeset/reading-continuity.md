---
"@kind-ui/agent-ui": patch
---

Keep the reader's place when older messages are added above with `controller.prepend()` on Web Components. A selection a streamed redraw collapses now comes back without the line break before it, also when the conversation isn't virtualized. A live Transcript follows segments added at its end while the reader is there, and stops once they scroll up.
