---
"@kind-ui/agent-ui": minor
---

Diff and Change Review handle files of any length, and show their lines three more ways.

- A file past 400 rows draws only the rows in view, so 50,000 lines scroll as smoothly as 50, and a line streamed into 20,000 costs what one streamed into 1,000 does. The 2,000-row cap and **Show full diff** are gone, with `DiffShowAll`, `kind-diff-show-all`, `api.showAll` and `DiffFileView.hidden`.
- **Split view**, **Wrap lines** and **Ignore whitespace** toggles, and `view`, `defaultView` and `onViewChange` to start with them or keep a person's choice. The split layout is new parts, `DiffPair` and, for the toggles, `DiffTools`.
- `highlight` is called for the lines in view, up to 600 at a time, instead of every file's whole text. Change Review highlights only the file it shows.
- Comparing `before` and `after` no longer freezes the page on a long file with many edits: 5,000 edits in 50,000 lines took minutes and now take about a second. Files compared that way offer Keep and Undo for the whole file, not each change, since their changes may be numbered another way than a full comparison would.

If you render a table's rows yourself, `DiffTableRow.change` is now `kind`, `"change"`, `"line"` or `"pair"`, and a column is `{ key, name }`. `diffRows` no longer puts `words` on its rows.
