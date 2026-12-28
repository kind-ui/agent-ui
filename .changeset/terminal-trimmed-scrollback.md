---
"@kind-ui/agent-ui": patch
---

Terminal updates faster when you cap its scrollback: dropping whole lines from the start of `output` as you add to its end now keeps the lines it already read instead of reading the whole output again.
