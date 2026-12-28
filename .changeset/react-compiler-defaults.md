---
"@kind-ui/agent-ui": patch
---

Move inline default render functions out of React component parameters so the React Compiler can optimize registry sources without the `lowerReorderableExpression` bailout. Rendering and public props are unchanged.
