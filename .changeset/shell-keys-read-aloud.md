---
"@kind-ui/agent-ui": minor
---

Add Kbd, Shortcuts Sheet and Read Aloud in every layer. Kbd shows a key combination in the person's platform symbols. Shortcuts Sheet is a dialog listing the page's registered shortcuts (those with a `description`, following the active scopes) and your own `items`, by group, opened by its trigger or a shortcut (`?`). Read Aloud reads text aloud with a play button and a bar holding Pause and a speed, through the browser's voice (`createSpeechSynthesis`) or a server voice (`createAudioSpeech`, which plays the audio the AI SDK's `experimental_generateSpeech` returns). `SpeechOutput` gains optional `pause`, `resume` and `setRate`; one voice speaks at a time on a page, so Read Aloud and Message's Read aloud stop each other. Thread Search and Sidebar register their shortcuts with a description, so the sheet lists them.
