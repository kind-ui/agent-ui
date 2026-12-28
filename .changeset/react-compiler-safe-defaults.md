---
"@kind-ui/agent-ui": patch
---

React components, including the copied registry files, no longer use inline function or JSX parameter defaults, which made the React Compiler skip them, so compiler-enabled apps now memoize them.
