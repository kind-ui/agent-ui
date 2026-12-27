# Agent UI agent history items: design

Status: built 2026-12-26.

Large agent apps render a thread's whole history, not only the turn that's running. A decision made yesterday, an answered question, a failed step or a finished subagent has to render as a settled record of what happened, with no live control that could act on it again. This adds that settled form to the components that render agent work, in every layer, through the shared core.

## Decisions

- **D1. One primitive, two forms.** A past decision or answer renders through the component that asked for it, not a separate "history" component, so its markup, styles and announcements stay the same. Confirmation's `readOnly` shows the outcome whatever the approval's `state`; Question shows its summary once `submitted` is set, as before.
- **D2. Who and when come from host data.** A decision's `by` and `at`, and Question's `answeredBy` and `answeredAt`, render as a byline after the outcome: "Alex · Nov 17, 2026, 10:02 AM". The time is absolute, in `timeZone` (UTC by default), so server markup and the browser agree without a clock.
- **D3. Can't respond is not resolved.** When the request is open but this person can't answer it (the run ended, no permission), `disabled` keeps the controls in view but unusable, and `disabledReason` says why in a `note` part. Hiding the controls would read as resolved.
- **D4. Feedback reuses the reason box.** A host decision option with `reason: true` opens Deny's reason box, labelled "Feedback", on its first press and sends on its second, with the text as `decision.reason`. It shares Deny's lock, focus moves and announcements.
- **D5. Question's step is controllable.** `step`, `defaultStep` and `onStepChange` (reasons `next-press`, `back-press`, `reset`) let a host keep the step in its own state. An option's `preview` shows under the choices while it's chosen.
- **D6. Compact notices sit inside rows.** `compact` on Notice and Guardrail Notice drops the icon, title and box for a row that has its own title. The root keeps a name: `aria-label` from `label`, else the variant.
- **D7. Unnamed steps fall back to their label.** A Step-based root points `aria-labelledby` at its title part only while one binds; without one (a Task rendered as a plain list), it takes `aria-label` from `label`. Before, it named an id that was never rendered.
- **D8. Result renderers are host code, keyed by kind.** Backends name the same tool differently, so a call's `resultKind` (else its `name`) picks a renderer the host registers: by context in React, Vue, Svelte and Solid (`ToolResults`, nested maps merged), and through a page-wide `registerToolResult` on Web Components. Core only hands the output part `{ kind, value, call, preliminary }`; it never imports a renderer, so Sources isn't bundled with Tool.
- **D9. A subagent links to its own view.** `href` (safe URLs only) shows Open as a link, else `onOpen` shows it as a button. `progress` is one line under the header while it runs, kept in place while empty so nothing moves, `model` joins the meta, and `attention` turns the mark to awaiting input, replaces the meta and is announced.

## Out of scope

Relative times ("2 hours ago") in bylines, which would need Day Separator's clock; editing a past answer; a history-only view mode across a whole conversation.
