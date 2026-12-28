---
"@kind-ui/agent-ui": patch
---

Update dependencies.

- The optional generative UI peers are now ranges: `@a2ui/web_core` `^0.19.0` and `@a2ui/agent` `^0.4.1` (were exactly 0.18.0 and 0.4.0), so a patch release of either installs beside Agent UI instead of failing with `ERESOLVE`. Hosts of the `experimental/genui` subpaths move to the 0.19 pair.
- The optional `mermaid` peer also accepts `^13.0.0`.
- Runtime dependencies: `diff` 10.0.1, `katex` 0.19.4, `marked` 18.4.4 (GFM table and emphasis fixes) and `remend` 1.5.3.
- Svelte registry items use declaration tags (`{const x = $derived(…)}`) instead of the deprecated `{@const}`, so they need Svelte 5.56 or later.
