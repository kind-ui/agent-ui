---
"@kind-ui/agent-ui": minor
---

Add Review Thread, a thread of review comments that isn't tied to a diff line, for discussing a plan, a whole file or a run's result. It replies, edits, deletes and resolves as Diff's line threads do, and Diff now draws its threads' status, buttons and composer keys from the same shared base, so both read alike. Its words live under `messages.reviewThread`. It ships in React, Vue, Svelte, Solid and Web Components (`<kind-review-thread>`), and as the `review-thread` registry item.
