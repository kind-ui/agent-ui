---
"@kind-ui/agent-ui": minor
---

Diff: a `patch` or `hunks` beside the file's full text (`after` or `before`) folds the lines between and after its changes, so a reader can open the whole file. `controller.reveal(pathOrId, line?, side?)` opens a file and scrolls to a line, `controller.startComment(...)` opens the composer there, and `pressFileComment` is public. Files take an `id`, handed back with Keep, Undo and comment drafts. The `scroller` option lets a page's own scroller scroll the files, which still draw only the rows in view. A row offering only Keep or only Undo keeps room for one button (`--kind-diff-action-width`), and a file's header actions share its row's hover fill.
