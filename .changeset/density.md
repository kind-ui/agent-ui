---
"@kind-ui/agent-ui": minor
---

Text is denser by default, as in coding-agent apps: prose reads at 15px, the composer's prompt at 14px (16px on touch screens, so iOS doesn't zoom) and menu rows are 28px. Set `data-kind-density="comfortable"` on `<html>` for 0.9's 16px prose and prompt, with every menu row 32px (text-only rows were 30px). The sizes are the new `--kind-prose-size`, `--kind-prompt-size` and `--kind-menu-row-height` tokens.

A message toolbar with nothing to press, such as Copy off and `messageActions` that render nothing, no longer leaves an empty row.
