---
"@kind-ui/agent-ui": minor
---

Timeline polish. Reasoning takes `lazy`, Step takes `static` for a row that doesn't open, and Thinking Indicator takes children for its own icon or label. Step Group exports `StepGroupHeaderTrigger`, `StepGroupHeaderIcon`, `StepGroupHeaderTitle` and `StepGroupHeaderMeta`. Plan takes a Markdown `body`, and Subagent an `avatar` element beside its elapsed time. Code Block takes a controlled `showCode`, header `actions` and `bounded={false}`. Markdown's `components` take `heading`, `list` and `table`, and a Markdown root trims the outer margins of its first and last element, a host's own included. Running spinners and dots pause while out of view (`data-kind-offscreen`).
