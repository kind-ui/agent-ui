---
"@kind-ui/agent-ui": minor
---

Sidebar no longer mounts its panel again when the window crosses `overlayBelow`. On narrow screens the panel becomes a modal dialog where it stands, instead of moving into a UI SDK Drawer, so its scroll position, focus and anything typed in it stay. The dialog still slides in from its side and closes on Escape or a press outside it, but no longer on a swipe. `SidebarPanelState` loses `drawer` and `drawerContent`, and the `sidebar` registry item no longer installs `internal-drawer`.
