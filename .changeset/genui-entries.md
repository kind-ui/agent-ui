---
"@kind-ui/agent-ui": minor
---

Add two entries for generative UI, empty for now: `@kind-ui/agent-ui/experimental/genui`, which will render A2UI v1.0 surfaces with Agent UI blocks, and `@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui/server`, for an AI SDK route. Their A2UI libraries are exact, optional peers that you install only to use these entries: `@a2ui/web_core` 0.18.0 for `./experimental/genui`, and `@a2ui/agent` 0.4.0 for the server entry. Nothing else imports them, so `.`, `./core` and the other entries are unchanged.
