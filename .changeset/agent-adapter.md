---
"@kind-ui/agent-ui": minor
---

Add an experimental coding-agent adapter at `@kind-ui/agent-ui/adapters/ai-sdk/experimental/agent`. `agentUIStream` passes a `HarnessAgent` turn's `fullStream` through the AI SDK's own UI message conversion and keeps the `raw` events an extra knows as `data-*` parts in place: `acp()` for plans, context usage and terminal status, `codex()` for subagents, and `claudeCode()` for task progress and the permission mode. Experimental subpaths are outside semver.
