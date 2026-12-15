---
"@kind-ui/agent-ui": minor
---

`ChatComposer` takes `settings`, the `createTurnSettings` your own controls change, and shows "Applies to your next message" beside Send while the chat's turn runs, or waits on the person, with settings other than the ones chosen since. Put a Model Control or an Approval Mode in `controls`, writing with `settings.set`, and send `settings.forRequest(id, messages)` from `prepareSendMessagesRequest`. In every layer; Web Components takes `settings` in `bindChat`.
