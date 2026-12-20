---
"@kind-ui/agent-ui": minor
---

Composer: `ComposerControls` holds your controls in one row, and moves the ones that don't fit, from the end, into a popover that "More controls" opens. Keep each control's value in your state: in React, Vue and Svelte a control mounts anew as it moves. Svelte takes them as `items`, a list of snippets; Web Components as children of `kind-composer-controls`.
