---
"@kind-ui/agent-ui": minor
---

Add Change Review, for going through a run's changed files one at a time: a File Tree of the files, each with its change and lines added and removed, beside the selected file's Diff, under the run's counts, Keep all and Undo all. Pass the same `files`, `onKeep` and `onUndo` as Diff, from `turnChanges`, git or a pull request. `]` and `[` move to the next and previous file from the list or the lines, and focus follows into the new file. Only the selected file's lines render, so selecting a file costs the same with 5 files as with 50. `selected`, `defaultSelected` and `onSelectedChange` choose the file; an agent can `select`, `next` and `previous`.

Also:

- `DiffSummary` renders the summary's title, counts, progress, Keep all and Undo all when you pass no children, as `Diff` does by default. A Web Components `kind-diff` fills in an empty `kind-diff-summary` and a `kind-diff-file` you write after it connects.
- A controlled File Tree's `value` or `expanded` change renders only the rows it reaches, not every row.
