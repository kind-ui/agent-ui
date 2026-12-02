---
"@kind-ui/agent-ui": minor
---

Show the working turn: what an agent is doing, what it needs from the person, and what it changed.

- **Diff** (new): the files an agent changed, from a patch or before and after, with Keep and Undo per change, per file, or all at once. Adds the `diff` package.
- **Step Group** (new): a turn's tool calls, commands or agents folded under one line that names the work and its most urgent status.
- **Approvals:** Confirmation, Tool and Terminal put **Deny** before **Approve**, the primary action now last. Always allow takes a scope ("in this project"), an approval can expire, and outcomes read the same everywhere ("Always allowed `npm test` in this project", "Expired before a decision"), with denied and expired marks. `Approval.state` gains `"expired"` and `"cancelled"`, so a `switch` over it that must be exhaustive needs two more cases.
- **Terminal** asks "Run `npm test`?" in its own header before the command runs, and says its result once.
- **Tool** titles read as sentences: `heading`, or the AI SDK adapter's `toolTitles`, else the name in words ("Search code").
- **Composer** steers a running turn: Enter steers, Alt+Enter queues, and Send's menu adds Stop and send. A Queue inside it docks to its top edge, with Send now, Edit and Remove on each row.
- **Message** shows queued, steering and not-sent delivery with Withdraw and Retry, and retrying with Retry now and "Failed after N attempts". Running steps, Status and the indicators say "No update for 2 min" when a run stalls.
- **Context Meter** breaks down what fills the window, offers Compact, and shows usage limits with their resets. **Notice** gains a reset line and ways out, for limit warnings.
- **Thread List** groups background runs by what needs the person, and archives and unarchives threads.
- **Checkpoint** restores the code, the conversation or both, says what will be lost, and can offer Compare.
- **Model Selector** and **Model Control** show each model's relative cost in its row.
