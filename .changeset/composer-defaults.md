---
"@kind-ui/agent-ui": minor
---

`ChatComposer` ships the defaults agent composers have, each with an opt-out, in every layer:

- `controls` adds to the defaults after Attach, like a Model Control or an Approval Mode, and `above` over the prompt, like a Context Bar; `children` still replace them. A Context Bar in a composer takes no room without chips.
- Up Arrow in an empty prompt brings back what the person sent in the chat; `history={false}` turns it off.
- An unsent draft is kept per chat in session storage; `draftKey={false}` turns it off.
- With `contextSize`, a Context Meter after Attach shows how full the window is once an answer's `metadata` has its `usage` or `totalUsage`.

Approval Mode offers Ask first, Allow edits and Full access (risky) when you pass no `modes`, exported as `APPROVAL_MODES`; `modes={[]}` offers none. Confirmation's Always allow shows its `alwaysScope` in the button, "Always allow `search_docs` in this chat", not only in its name.
