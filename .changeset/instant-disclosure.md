---
"@kind-ui/agent-ui": minor
---

Work rows open and close faster and start moving in the frame after the press. Their content now animates over the new `--kind-duration-disclosure` (150 ms) and `--kind-ease-disclosure` tokens instead of the 280 ms panel token, so set `--kind-duration-disclosure: 0ms` to turn the motion off. A row whose `motion` is left out now follows the nearest `data-kind-motion` attribute around it, which Conversation's `motion` and a row's own `motion` write, so one setting reaches every nested work row.

Pages also stop restyling the whole document on every inline style write. A Reasoning Effort rule tested an inline style inside `:has()`, so each Scroll Area measurement in a row's first open restyled the page, giving a frame of 50 ms or more.
