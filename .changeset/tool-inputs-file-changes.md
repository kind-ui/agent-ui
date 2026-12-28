---
"@kind-ui/agent-ui": minor
---

Tool results can now replace or hide a call's input. `ToolResults` takes `inputs`, renderers by kind or `false` to leave that kind's input out; Tool takes `inputHidden`; Web Components add `registerToolInput`. A `"file-change"` result kind shows each file's path, its added and removed line counts and its diff, through `ToolFileChanges` (`renderToolFileChanges` on Web Components). Rows a host draws itself can match work rows with `data-kind-step-row` and the new `--kind-step-row-gap`, `--kind-step-row-padding-block` and `--kind-step-row-padding-inline` tokens.
