---
"@kind-ui/agent-ui": minor
---

Add Facts, a generative UI block: labels beside their values as a description list, in one or two columns, each with an optional hint. `factsPrimitive` comes from `@kind-ui/agent-ui/experimental/genui/facts`, not `./core`, and the `facts` registry item renders it in every layer. Server markup hydrates without a change, and a fact added or changed keeps the other rows' elements.
