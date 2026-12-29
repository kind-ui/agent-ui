---
"@kind-ui/agent-ui": minor
---

Thread List can fold its groups, show a leading icon and meta chips, and take your own row actions:

- `collapsibleGroups` turns each heading into a `ThreadListGroupToggle` with `aria-expanded` and `aria-controls`. A folded group's chats leave the list, so the arrow keys skip them. Folding is controlled through `collapsedGroups` and `onCollapsedGroupsChange`, or left uncontrolled with `defaultCollapsedGroups`. Agents get `toggleGroup`.
- `Thread.icon` (an image URL, drawn by `ThreadListRowIcon`) and `Thread.meta` (chips drawn by `ThreadListMeta`).
- `rowActions` add items to every row's menu, before Delete. Choosing one calls `onRowAction(id, threadId, details)`; on Web Components it fires `rowaction`, with `detail.value` and `detail.threadId`. Agents get `rowAction`.
- `threadListRowAttrs(state)` gives a custom row the same `data-*` attributes as the default rows.

`view="archived"` now groups archived chats by their `group`. With `onDelete` or `rowActions`, archived rows get a menu holding Unarchive, those actions and Delete, in place of the Unarchive button alone.
