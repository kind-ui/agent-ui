---
"@kind-ui/agent-ui": minor
---

Keep many chats running over your own store. `useChatThreads({ store, chat })` (Web Components: `createChatThreads` and `bindThreads`) takes a `ChatStore`, `{ list, load, rename?, remove?, search? }` over your routes, and `chat`, which makes a thread's AI SDK chat as you make one now (`new Chat({ id, messages })`, Vue's `useChat({ id, messages })`, `createChat` in Solid and Web Components). Pass its result to `ChatThreads`, a Thread List, and its `chat` to the conversation and composer.

- Each thread the person opens keeps its chat, so switching never stops a turn: it keeps streaming, and an approval it asked for waits where it was.
- Each open thread's row reads its run from its last message: Running, Waiting for approval (naming the tool), Needs input, Failed, or Done until the person opens it. A chunk in the open chat changes nothing in the list.
- Rename and Delete show only when your store has them; Delete stops the thread's turn first. `search` sets `query` and `results` for Thread Search, dropping answers to older queries.
- A new chat joins the list, titled by its first message, once it's sent, and the list is read again when a turn ends, so a title your route wrote shows.
- While a thread's messages load, or after they failed to, `threads.loading` and `threads.error` say so; disable the composer then and pass the conversation `status`, `error` and `onRetry`, as the guide does (`bindThreads` does it for you). `ChatConversation` now shows Conversation's loading and error parts for the `status` you pass.
- Thread List: Enter opens a thread whose row has no `href`.
- The threads code is in `@kind-ui/agent-ui/adapters/ai-sdk/threads` (4.4 KB gzip), so a single chat doesn't load it.
