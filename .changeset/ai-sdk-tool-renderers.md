---
"@kind-ui/agent-ui": minor
---

Typed tool renderers for the AI SDK chat. Each `ai-sdk-chat` item exports `defineToolRenderers<ChatMessage>()`, which gives a tool its own `heading`, `output` or whole `render`, typed from the chat's tools, so a misspelled tool or field is a type error; a tool without one stays a Tool. `terminalTool` shows a command as a Terminal that asks "Run `cmd`?" and reads its exit code, and `diffTool` shows a patch as a Diff inside Tool. `data` renders `data-*` parts by name. The `ai-sdk-chat` items now bring Terminal and Diff.
