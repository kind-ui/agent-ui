---
"@kind-ui/agent-ui": minor
---

`@kind-ui/agent-ui/experimental/genui` now reads A2UI v1.0: `Processor` applies `createSurface`, `updateComponents`, `updateDataModel` and `deleteSurface` messages to surfaces of resolved nodes, with the basic catalog's 14 functions, `@checks`, actions and a URL policy for every URL a catalog marks. `basicCatalog` is the basic catalog compiled. The component graph checks and the regex dialect load on first use; `preloadChecks()` loads them up front. Rendering comes in a later release.
