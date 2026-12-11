---
"@kind-ui/agent-ui": minor
---

Update every `@ui-sdk/*` dependency from `0.1.0-beta.17` to `0.1.0-beta.25`.

- In Svelte, a component given an `id` keeps its name in agent snapshots.
- In Svelte and Solid, the composer's editor announces its `@` and `/` suggestions from the first render.
- Agent snapshots leave out Markdown and Streaming Text, which have no name, state or actions.
- Sidebar's agent actions, and the `SidebarApi` getters behind them, are `expand` and `collapse` instead of `open` and `close`: UI SDK now checks an agent's `open` or `close` against an `open` state, which Sidebar keeps for its drawer and leaves false while the panel shows beside the page.
- An agent action that changes nothing, like Queue's `reorder` to an index it can't take, now fails its step with "changed nothing" instead of passing with `false`.
