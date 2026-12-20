---
"@kind-ui/agent-ui": minor
---

Composer: mention categories, grouped suggestions and command arguments.

- A `mentions` item with `items` is a category, like Files: choosing it lists its items under its name, and Backspace or the back arrow returns. `items` can be a search function, and the list says it's loading.
- `mentions` and `commands` items take a `group`, listed under its heading.
- A command takes `arguments`, asked for after its name, and `send`, which sends the draft once chosen.
