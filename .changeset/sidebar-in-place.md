---
"@kind-ui/agent-ui": minor
---

Sidebar no longer mounts its panel again when the window crosses `overlayBelow`. On narrow screens the panel becomes a modal dialog where it stands, instead of moving into a UI SDK Drawer, so its scroll position, focus and anything typed in it stay. It still slides in from its side and closes on Escape, a press outside it or a swipe toward its edge (reason `drag`). The dialog's code loads the first time the window is narrow, so a sidebar that's only ever beside the page doesn't load it.

**Breaking:** `SidebarPanelState` no longer has `drawer` or `drawerContent`, the `sidebar` registry item no longer installs `internal-drawer`, and the panel renders a `section` rather than an `aside` in React, Vue, Svelte and Solid (ARIA allows an `aside` no `dialog` role), with the same `complementary` role beside the page. Migration: a custom `SidebarPanel` `render` that wrapped the panel in a Drawer from those keys renders the panel itself; it's the dialog under `overlayBelow` (`overlay` in the same state). A stylesheet that selected the panel as `aside` selects `[data-sidebar-part="panel"]`.
