---
"@kind-ui/agent-ui": minor
---

`ChatConversation` ships the defaults agent chats have, each with an opt-out, in every layer:

- Every settled message has Copy, a person's Edit and an answer's Regenerate, without `branches`. On a pointer that hovers, the actions take no room until hover or focus; the last answer's and a touch screen's always show. `copy={false}` hides Copy, and `onFeedback(messageId, rating)` adds thumbs to answers.
- Each turn's work folds into one Step Group line by default, naming up to three kinds of work; `group={false}` turns it off. The time counts from the turn's first request across an approval's continuation, and thinking that streams after the last tool stays in view until it's done. A Step Group too small to fold is still named for people and agents.
- Edit and regenerate keep every version by default, except in a chat that spreads `harnessTools()`, which sets `branches: false`, since a coding agent's own history can't be rewound; `branches={false}` turns them off.
- An empty chat says "How can I help?" (`emptyTitle={false}` hides it) and offers `starters`, which send on a press.
- Messages keep a reading width of `--kind-chat-max-width`, centered, and the composer with them.
- `header`, `messageActions` and `messageFooter` add to a message without replacing the defaults, and a tool renderer's `artifact` shows what a call made under the answer, outside the folded work.
