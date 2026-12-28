---
"@kind-ui/agent-ui": minor
---

Components that show past agent work. Confirmation takes `readOnly` to show a past decision without its choices, a byline from the decision's `by` and `at`, `disabled` with `disabledReason` for a request no one here can answer, and a `reason` on a host decision option, which asks for feedback before it sends. Question takes `answeredBy` and `answeredAt`, `disabled` and `disabledReason`, a `preview` on each option, and a controlled `step` with `defaultStep` and `onStepChange`. Notice and Guardrail Notice take `compact`, which shows only the body inside a row that has its own title. Tool takes `resultKind`, and `ToolResults` (`registerToolResult` on Web Components) renders a kind's results your way, like a web search's through Sources. Subagent takes `href` or `onOpen` for its own view, `progress`, `model` and `attention`. A Task without `TaskTrigger` is named by its `label`.
