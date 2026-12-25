---
"@kind-ui/agent-ui": minor
---

Markdown renders your own links, images, inline code and code blocks. Pass `components` with `link`, `image`, `inlineCode` or `code` to Markdown or Reasoning, or `markdownComponents` to `ChatConversation`, so a file path becomes a link to your repository or an image opens in your viewer. Each gets the checked URL and the target as the agent wrote it, and finished blocks don't render again as text streams.

`<details>` and `<summary>` render as a button that shows and hides what's inside, and find in page and Conversation Search open it for a match. Other raw HTML still shows as text.

Markdown Table has a menu beside its copy button that copies the table as Markdown, CSV or HTML, and its `copy` action takes the format. Copy as HTML pastes as a table in documents.
