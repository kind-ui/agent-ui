---
"@kind-ui/agent-ui": minor
---

Sidebar: `onLayoutChange(layout, details)` reports each width change and can cancel it; a double-click on the open panel's handle gives it back `resetSize` (its `defaultSize` unless set), and so does `resetSize()` on a `createSidebarController()` handle, the Web Components element's `api` and agents; a new `minSize` or `maxSize` fits the open panel into its bounds; `--kind-sidebar-inset` and `--kind-sidebar-offset` fit the panel and drawer around app chrome, and `--kind-sidebar-grab` widens a closed panel's handle. On Web Components, layout changes fire `sidebarlayoutchange`.
