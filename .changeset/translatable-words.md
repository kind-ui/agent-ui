---
"@kind-ui/agent-ui": minor
---

Translate components' words. Set `messages` (a `locale` and each component's words, with plural forms and `{name}` placeholders) once through `MessagesProvider` in React, Vue and Solid, `setMessages` in Svelte, or `provideMessages` for Web Components, and override words on one component with `labels`. Code Block, Markdown, Markdown Table, Connection Status, Notice and Guardrail Notice read them first; Connection Status's `labels.countdown` function of seconds keeps working.
