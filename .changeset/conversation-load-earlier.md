---
"@kind-ui/agent-ui": minor
---

Conversation loads older messages: `onLoadEarlier` runs as the reader nears the top, `ConversationEarlier` reads "Loading earlier messages" until its promise settles and "Beginning of conversation" once `hasEarlier` is `false`, and the reader's place holds exactly as the messages arrive above, virtualized too. `ChatConversation` renders `ConversationEarlier`. Web: `can-load-earlier` fires `loadearlier`, and `bindChat` adds a `kind-conversation-earlier` when the conversation has none.
