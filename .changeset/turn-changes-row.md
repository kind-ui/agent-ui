---
"@kind-ui/agent-ui": minor
---

Under each answer that changed files, `ChatConversation` now shows one line once the turn has finished, "3 files changed +12 −3" with Review, which opens a Change Review of the turn's edits under it: a file list beside each file's lines, ] and [ to move file to file, and Escape to fold it again. Its files are `turnChanges`', so `harnessTools()` chats get it with no code. Pass `changes={{ onKeep, onUndo }}` to keep or undo files and changes (the row shows the outcome once your promise resolves), `files` to review your own, like a git diff, `onReview` to open the review in your own panel, or `changes={false}` to turn it off.

Change Review gains `collapsible`, with `expanded`, `defaultExpanded` and `onExpandedChange`, and the `ChangeReviewHeader`, `ChangeReviewTitle`, `ChangeReviewCounts`, `ChangeReviewTrigger` and `ChangeReviewBody` parts. The durable-runs guide shows progress from a workflow's steps as a `data-*` part.
