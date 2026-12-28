---
"@kind-ui/agent-ui": patch
---

Long tables, lists and code blocks take much less work to stream: Markdown parses only the last row, item or line of the block being written, not the whole block on every chunk. The engine's `stats()` also counts the characters it parsed.
