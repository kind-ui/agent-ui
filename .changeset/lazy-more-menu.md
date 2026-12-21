---
"@kind-ui/agent-ui": patch
---

Message's More menu draws its rows the first time it opens, in every layer, so a message that never opens it mounts only its button and an empty menu. Switching back to a long `ai-sdk-chat` thread renders 16% fewer React components (2,082 to 1,749) and 21% fewer Vue ones. Agents keep `copyMarkdown`, `download` and `downloadChat`, which never needed the menu. `MessageMoreState` gains `onOpenChange` and `opened`.
