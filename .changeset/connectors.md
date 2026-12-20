---
"@kind-ui/agent-ui": minor
---

Add Connectors: a composer button showing how many tools are on, opening a menu of MCP servers. A connected server opens a submenu with "All tools" and a switch per tool; one that's connecting, needs sign-in or failed says so, and one that needs sign-in calls `onSignIn`. The host owns each tool's `enabled` and hears changes through `onToolsChange`. Agents get `setTool`, `setConnector` and `signIn`.
