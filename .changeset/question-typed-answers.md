---
"@kind-ui/agent-ui": minor
---

Question asks for typed answers, as MCP elicitation forms do:

- `kind` adds `"number"`, `"boolean"` and `"secret"`, and a question takes `description`, `format` (`"email"`, `"uri"`, `"date"`, `"date-time"`), `min`, `max` and `integer`. Each is UI SDK's own field: Input, Date Input, Number Input, Switch, or Password Input with its reveal button.
- Answers are checked before **Submit**: one that doesn't fit says why under its field, and Submit waits until every answer fits.
- A secret's answer reaches only `onSubmit`: never `value`, `onValueChange`, the agent's view or the summary, which reads "Provided". An agent can't type one.
- `onCancel` runs on Escape in the form, beside Skip, as elicitation's `cancel` beside `decline`, and Question's `description` shows above the questions.
- `elicitationForm(params)` and `elicitationContent(questions, answers)` from `@kind-ui/agent-ui/adapters/ai-sdk` turn an MCP elicitation request (specification 2026-07-28) into Question's props and its answers into the result's `content`.
- On `<kind-question>`, `can-cancel` and `questioncancel`.
