---
"@kind-ui/agent-ui": minor
---

Add inline review comments to Diff. Pass `threads` to show comment threads under the lines they're on, old or new side, and `onComment` to let a person comment on a line or a range of lines, or reply, from a composer that keeps its draft until your promise resolves. `onResolve` offers Resolve and Reopen, resolved threads fold to their title, and a thread whose line left the diff shows as outdated. The lines' comment buttons are one Tab stop with arrow keys, and agents get `comment`, `reply`, `resolve` and `reopen`. A Diff without `threads` or `onComment` loads none of the comment code.
