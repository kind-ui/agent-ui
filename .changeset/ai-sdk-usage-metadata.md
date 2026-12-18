---
"@kind-ui/agent-ui": minor
---

Add `@kind-ui/agent-ui/adapters/ai-sdk/usage`, a server-only helper for the route: `messageMetadata: usageMetadata({ prices })` writes `createdAt`, each step's `usage`, each request's total and `cost` under `runs`, and `finishedAt`. `pricesFromGateway(models)` reads AI Gateway's per-token prices.

- The composer's Context Meter now reads the last step's tokens, so a multi-step turn no longer reads as a fuller window than it is. Routes that send only `totalUsage` or `usage` read as before.
- A turn continued after an approval keeps its first request's tokens: `summarizeTurn` sums every request's `runs`, and gains `cost`.
- `view.usage(chat)` returns `{ context, thread, cost?, currency }` instead of the newest answer's `TokenUsage`; read `.context` for the old value.
