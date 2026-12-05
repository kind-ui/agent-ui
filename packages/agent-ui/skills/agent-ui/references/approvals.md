# Approvals

When the agent wants to do something a person should decide, the person decides. Agent UI shows the request, records the outcome in its place, and makes an agent's attempt to decide wait for a person too. Your job is to wire the decision through, never to make it.

## Never decide for the person

- Don't call `onApprove`, `addToolApprovalResponse({ approved: true })`, a Plan's accept, or a Checkpoint's restore from code that runs without a person's press.
- Don't make a tool skip approval on the client. Whether a tool needs approval is the server's `toolApproval` policy; don't loosen it to make a demo run, and let `toolApprovalWithRules` decide what a person's Always allow covers.
- Don't pick a risky Approval Mode by default, and don't change the mode for the person.
- Don't return `true` for `confirm` questions in `createAgent`'s `allow`, and don't set `agentConfirm={false}` unless your app asks the person another way.
- An approval the AI SDK made automatically maps to `approval.state: "auto"`, and the Tool shows no buttons for it. That's the server's decision, not yours to fake.

## Tool approval

A Tool whose `call.approval.state` is `"requested"` shows **Deny** and **Approve** (in that order, the primary last) as soon as you pass `onDeny` and `onApprove` (see [compose.md](compose.md#tool-calls-and-approvals) and [ai-sdk.md](ai-sdk.md)):

- `approvalReason` opens a reason box on the first Deny; `onDeny` gets `{ reason }`.
- A callback may return a promise. The buttons lock while it's pending, and after it resolves they stay locked until the host reports the request (`state: "responded"`, a new `approvalId` or a new `generation`). A rejection unlocks them; to show "Decision not sent. Try again.", set the approval's `state` to `"submit-failed"`.
- `onAlwaysAllow` adds **Always allow** between them. Pass `alwaysTarget` (what, like `"search_docs"`) and `alwaysScope` (where, like `"in this project"`); the decision carries `always: true` and `scope`. Record both in `decision`, and keep the allow list yourself. `risk: "danger"` hides it and makes Approve a danger button.
- Set `expiresAt` on the approval to show "Decide in 4 min"; report `state: "expired"` (or `"cancelled"`) when it lapses.
- Once the approval is settled, the buttons give way to the outcome ("Approved", "Always allowed `search_docs` in this project", "Denied: <reason>", "Expired before a decision"), at the same height, so the conversation keeps what was decided.

## Command approval

A Terminal takes the same `approval`, `onApprove` and `onDeny` before its command runs. While it waits, its title asks "Run `npm test`?" and the approve button reads **Run**. Record the decision on `approval`, then start the command and stream its `output`; the outcome stays above the output.

```tsx
<Terminal
  command="npm test"
  approval={approval}
  output={output}
  onApprove={() => record(true)}
  onDeny={() => record(false)}
/>
```

Pass `onAlwaysAllow` with `alwaysTarget` ("npm test") and `alwaysScope` ("in this project") only if your app keeps an allow list, and use the same words in your settings. Pass `risk="danger"` with a `riskText` for a destructive command; it can't be always-allowed.

## Confirmation

For an action that isn't a tool call (sending an email, deleting a file), render a Confirmation with an `Approval`:

```tsx
import type { Approval } from "@kind-ui/agent-ui";
import { useState } from "react";
import { Confirmation } from "@/components/ui/confirmation";

const [approval, setApproval] = useState<Approval>({ approvalId: "delete", generation: 1, state: "requested" });
const record = (approved: boolean, reason?: string) =>
  setApproval({ ...approval, state: "responded", decision: { approved, ...(reason && { reason }) } });

<Confirmation
  label="Delete notes.md?"
  approval={approval}
  reason
  onApprove={() => record(true)}
  onDeny={({ reason }) => record(false, reason)}
/>;
```

Run the action only after `onApprove`, on your server if it matters. A new request for the same thing gets a new `generation`.

## Other decisions

| Component | The person decides | Pass |
| --- | --- | --- |
| Plan | to start a proposed plan | `onAccept`, then `accepted` once recorded |
| Question | answers the agent needs before it goes on | `questions`, `onSubmit`, `onSkip`, then `submitted` |
| Checkpoint | to restore the code, the conversation or both to an earlier point | `onRestore` (its `details.scope`), then `restored`; `scopes`, `changes` and `laterMessages` for what's lost |
| Subagent | to stop a subagent | `onCancel` |
| Diff | to keep or undo an agent's edits, by file, by change or all at once | `onKeep`, `onUndo`, then each file's `decision` |
| Approval Mode | how much the agent may do without asking | `modes` (mark the risky one `danger: true`), `value`, `onValueChange` |

Approval Mode only records the person's choice. Enforce it where the tools run: with "Ask every time", every tool call needs approval; with a `danger` mode, say in its `description` what it allows.

## For agents

A Confirmation, a Tool's approval and the components in the table render `data-agent-confirm`, so an agent's `approve`, `deny`, `accept`, `submit`, `skip`, `restore`, `cancel`, `keep`, `undo` or `setValue` waits for the person through `createAgent`'s `allow`. See [agents.md](agents.md#ask-the-person-first).
