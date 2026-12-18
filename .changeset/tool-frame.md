---
"@kind-ui/agent-ui": minor
---

Add Tool Frame: an MCP Apps view (`ui://`, specification 2026-01-26) for a tool call in a sandboxed frame. It hears the call's input and result, grows to the height it reports, and asks a person through a Confirmation before the view calls a tool, sends a message or opens a link. Messages count only from the view's own window and origin, and a view that navigates away is cut off. `proxy` loads it through MCP Apps' sandbox proxy.
