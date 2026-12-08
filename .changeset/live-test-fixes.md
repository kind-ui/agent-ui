---
"@kind-ui/agent-ui": patch
---

Fixes from running a real coding agent (fx on `HarnessAgent`) through the AI SDK stack:

- A steer a harness accepted reads "Steering…" until the run's next model step, then as the person's turn just before it; one sent during the final answer, which no step reads, ends "Not sent" with Retry instead of vanishing. A turn paused on an approval keeps its steer waiting. Answer `HarnessAgent` steers with `{ type: "accepted" }`; `"delivered"` still means the model read it.
- While a turn waits on an approval or a tool's output, `ChatComposer` no longer sends a new message into it: with `queue`, Send reads Queue and the message goes once the turn is answered; without it, the composer waits. `waitsOnPerson(chat)` says when, and `composerSends` takes `waiting`.
- `createTurnSettings` keeps the model, effort or approval mode a turn started with for its continuations, so changing them mid-turn applies to the next message instead of ending the turn, and `pending(chat)` says when to show "Applies to your next message".
- A turn whose stream carried an error is the message's error, with one Retry: `createChatConnection` no longer reads the chat cancelling the body as a dropped stream, which showed Offline and a second Retry. A hidden Connection Status holds no words.
- An open Sidebar beside the page no longer walls the rest of the page off from agents: its state says `expanded`, and `open` only while it's a modal drawer, which UI SDK's agent bridge reads as a popup over the page.
- A denied or expired command reads "Denied" (status `cancelled`), not `error`, though a harness fails its call. File Tree leaves out a zero count: a new file reads "+8", not "+8 −0".
- The coding-agents guide's route passes `originalMessages` to `toUIMessageStream` (without it every turn after an approval failed), names fx's Codex `model`, logs the error `getHarnessErrorMessage` hides, and parks the session after a Stop only once the turn has wound down, so the next turn resumes it.
