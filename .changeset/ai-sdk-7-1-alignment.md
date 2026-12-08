---
"@kind-ui/agent-ui": minor
---

Align the AI SDK adapter with `ai` 7.1:

- A message the person steered while it ran (`experimental_createSteering`, a `steering-message` part) reads as their turn where the model saw it: the answer before it keeps its row, the steer is a user message, then the rest of the answer follows in a new row, so nothing on screen moves when the steer arrives. Retry on it continues the turn rather than regenerating, so the steer isn't lost.
- `actions.answer(toolCallId, output)` gives a client tool, one without `execute`, its output through the chat's `addToolOutput`, and `actions.answerError(toolCallId, errorText)` fails it. Tool renderers get them as `answer(output)` and `answerError(errorText)`. `ChatLike` gains an optional `addToolOutput`, which every AI SDK chat has.
- Always allow now reads from the approval itself: the server's automatic approval and the person's Always allow both carry the reason "Always allowed in this chat", so the words survive a reload or new storage. `createApprovalRules` no longer keeps which approval ids were always allowed, and `allowedIn` is gone; `allow` keeps its signature.
- `always` on a provider-executed tool, like a coding agent's built-in `bash`, offers nothing, since the route's `toolApproval` never sees those calls. Development builds warn once per tool.
- The package's type tests now also run against the oldest `ai` the peer range takes, 7.0.173. Keep `ai` and `@ai-sdk/*` on one version: each `@ai-sdk/*` package depends on an exact `ai`.
