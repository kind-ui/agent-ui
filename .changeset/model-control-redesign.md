---
"@kind-ui/agent-ui": minor
---

Model Control opens a short menu: your toggles first, then **Model**, **Effort** and **Context window**, each a row that shows its value and opens a submenu.

- The Model submenu lists every model in one list, no longer under provider headings. A model marked `more` goes in a **More models** submenu at the end, which `setModel` still reaches; `moreLabel` renames it. `actions` sit after the models in that submenu.
- A model without an `icon` shows its family's mark, in its row and on the button: Claude, GPT, Gemini, Grok, MAI or Mistral, read from its `id`, `name` and `group`. `icons={false}` turns it off. `modelIcon(model)`, the marks (`MODEL_MARKS`, svg-logos' own) and `svgIconBody` are exported from `@kind-ui/agent-ui/core`.
- New `contextWindows`, `contextWindow`, `defaultContextWindow` and `onContextWindowChange` add a Context window row, and `ModelOption.contextWindows` names the ones a model supports; an unsupported one falls back with the reason `model-change`, as effort does. Agents get `setContextWindow`. On Web Components, listen for `contextwindowchange`.

Breaking: the rows are submenus now, so a test or host that pressed a model or level in the menu opens Model or Effort first. Host `settings` toggles come before Model (choices still come after). `SettingsMenuChoiceRow` loses `inline` and gains `more`, and the row id `context-window` is reserved.
