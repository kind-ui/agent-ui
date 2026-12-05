---
"@kind-ui/agent-ui": minor
---

Add the run runtime's contracts and message tree to `@kind-ui/agent-ui/core`, the first step toward branches, runs and threads over any backend:

- `ThreadBackend` is the contract a backend implements (an AI SDK chat, a protocol session or your own): its linear history in `snapshot()`, `send`, `stop`, `respond`, and optional `setHistory`, `regenerate`, `resumeTurn`, `reconnect` and `steer`, which gate the controls they back. `RunState`, `RunStatus`, `RuntimeDraft`, `RuntimeDecision`, `StoredTree`, `ThreadListAdapter`, `HistoryAdapter` and `AttachmentAdapter` come with it.
- `createMessageTree()` keeps every message a thread has seen. `reconcile(messages)` walks a backend's history against the path: equal ids keep their objects, and a history that differs (or drops its tail) becomes a branch, so no message is lost. A user message changed under its id outside a run keeps its old version as a sibling. `planEdit` and `planRegenerate` return the history to hand `setHistory`, `switchBranch` follows the last chosen child to a leaf, `rewind` returns a message's text and files, `branches` gives Message's `branchIndex` and `branchCount`, and `export`/`import` round-trip a `StoredTree`.
