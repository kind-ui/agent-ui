---
"@kind-ui/agent-ui": minor
---

Fold each turn's work into one summary line. Pass `group` to `ChatConversation` (Web Components: `bindChat`'s options) and everything an assistant turn did up to its last tool call sits under one Step Group that names it, "Read `auth.ts`, edited 2 files and ran `npm test`", and how long it took. It stays open while the turn runs or waits on you, and folds a second after it finishes; the answer after the work stays out.

- A tool's `summary` words its calls (`{ live: "Running", done: "Ran", one: "command", many: "commands", target }`); `harnessTools()` sets them for every built-in, and `terminalTool`, `diffTool` and the other presets take one.
- `summarizeTurn(message, { status })` reads an AI SDK `UIMessage` into its status, its calls as Step Group items, its model steps, how many calls need you, its time from `metadata.createdAt` and `finishedAt`, and its `metadata.totalUsage` in Context Meter's shape. Each message from the chat view carries it as `summary`, kept as one object while a chunk doesn't change it. Write the times and usage with `messageMetadata` on `start` and `finish`.
- `harnessTools` and `codexPatchFiles` moved to `@kind-ui/agent-ui/adapters/ai-sdk/harness`, so a chat without a coding agent doesn't load them; the layers' `ai-sdk-chat` items still export `harnessTools`. `@kind-ui/agent-ui/adapters/ai-sdk` is 9.4 KB gzip, down from 11.3 KB.
