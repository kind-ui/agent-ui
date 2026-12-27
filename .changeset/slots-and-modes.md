---
"@kind-ui/agent-ui": minor
---

Smaller slots and modes for apps that already own their layout:

- Step Group takes `controls`, the IDs of rows you render elsewhere, like in a list your app virtualizes. Its trigger's `aria-controls` names them beside the group's content, which holds only the children you pass (nothing, for a header alone), and the group won't fold while focus or a selection is in either.
- Plan takes `collapsible={false}` for a plan that always shows its steps: a new `PlanHeader` holds the icon, title and meta in the trigger's place, and the plan refuses to close.
- Checkpoint takes `unavailableScopes`, the scopes this checkpoint can't restore with why. Their radios are disabled with the reason under the label, and the dialog starts on one that can be restored.
- Dictation takes `phase` with `onPhaseChange` for apps that record and transcribe themselves: its buttons ask for a phase rather than running a `source`, and `level` and `interim` feed the waveform and the words heard. With a `source`, `onPhaseChange` reports each change too. Web Components fire `phasechange`.
- Typing Indicator's dots loop in CSS, with no script running, and `--kind-dot-flow: none` on any ancestor holds them still.
