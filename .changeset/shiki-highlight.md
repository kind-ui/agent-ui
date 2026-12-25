---
"@kind-ui/agent-ui": minor
---

Add a Code Block `highlight` over Shiki, from `@kind-ui/agent-ui/highlight/shiki`: install `shiki`, an optional peer, and pass it to Code Block in any layer. Shiki and each grammar load on first use, streamed code is highlighted again only on its last line, and token colors are the `--kind-syntax-token-*` tokens, which follow light and dark.
