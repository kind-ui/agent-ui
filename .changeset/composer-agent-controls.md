---
"@kind-ui/agent-ui": minor
---

`ChatComposer` shows the agent's controls: pass `settings` from `createTurnSettings` with `models` (and `levels`, `contextWindows`) for a Model Control after Attach, and `approvalMode` (`true` for `APPROVAL_MODES`, or your own modes) for an Approval Mode after it, then the Context Meter. A choice made while a turn runs or waits on the person applies to the next message, which "Applies to your next message" says beside them. Send it from `prepareSendMessagesRequest` with `settings.forRequest(id, messages)`. In every layer; Web Components takes the same options in `bindChat`. `ChatSettings` types the choices, and `chatSettingsChanges(settings)` gives the controls' change handlers.
