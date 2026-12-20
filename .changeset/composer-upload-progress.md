---
"@kind-ui/agent-ui": minor
---

Composer and Attachments: upload progress and retry per file.

- Composer's `upload(file, { signal, onProgress })` uploads each file as it attaches. Its chip shows how far it has come, Send waits for it, and what it resolves with becomes the attachment's `uploaded`. A failed upload marks the attachment `error: "upload"` with Retry; removing a file aborts its upload.
- Attachments items take `progress` and `error: "upload"`, and `onRetry` offers Retry on a failed chip: a button for the pointer, Enter on the focused chip, and the agent action `retry`. Web Components: the `can-retry` attribute and `retry` event.
