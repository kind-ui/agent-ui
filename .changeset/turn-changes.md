---
"@kind-ui/agent-ui": minor
---

See everything a coding turn changed in one place: `turnChanges(message, renderers)`, from `@kind-ui/agent-ui/adapters/ai-sdk`, gives one Diff file per path for a message's whole turn. Pass it the renderers you pass `ChatConversation`, like `harnessTools()`, and hand the result to Diff's `files`.

- It reads every call those renderers show as a Diff, in order, a subagent's included, so your own `diffTool`s count too. A path changed by several calls is one file whose changes are each call's, in order; a write replaces the calls before it. A coding agent's `fileChange` rows list their path with no changes. Calls that failed or still wait for approval are left out, and a file streams while a call's input does.
- New `DiffFile.lineNumbers`: `false` hides a file's line numbers, and their columns take no room. `harnessTools()`'s `edit` and Codex's updated `apply_patch` files set it, since an edit of a few lines would number them from 1.
- Diff no longer writes an empty `data-line` on a number cell without a number.
