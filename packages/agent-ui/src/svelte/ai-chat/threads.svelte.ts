import type { ChatLike } from "@kind-ui/agent-ui/adapters/ai-sdk";
import {
  type ChatThreadsOptions,
  type ChatThreadsState,
  createChatThreads,
  type ChatThreads as Threads,
} from "@kind-ui/agent-ui/adapters/ai-sdk/threads";
import { untrack } from "svelte";
import type { UIMessage } from "./view.js";

// Each chat's effect lives as long as the chat, not the component that opened it.
function watchChat<UI extends UIMessage>(chat: ChatLike<UI>, changed: () => void) {
  return $effect.root(() => {
    $effect(() => {
      const { messages, status, error } = chat;
      void [status, error, messages.length, messages.at(-1)];
      untrack(changed);
    });
  });
}

/** What `useChatThreads` returns: the threads now, read reactively, and what to do with them. */
export type ChatThreadsResult<Chat> = Readonly<ChatThreadsState<Chat>> &
  Omit<Threads<Chat>, "get" | "subscribe" | "destroy">;

/**
 * Threads over your chat store, a chat per thread you open, so a run keeps going when the person switches. `chat`
 * makes a thread's `new Chat({ id, messages, transport })` from `@ai-sdk/svelte`. Its fields are getters: pass
 * `threads.chat` to `ChatConversation` and `ChatComposer`, and the result to `ChatThreads`.
 */
export function useChatThreads<UI extends UIMessage, Chat extends ChatLike<UI>>(
  options: ChatThreadsOptions<UI, Chat>,
): ChatThreadsResult<Chat> {
  const threads = createChatThreads(options, watchChat);
  let state = $state.raw(threads.get());
  threads.subscribe(() => {
    state = threads.get();
  });
  const { open, create, rename, remove, search, refresh } = threads;
  const result = { open, create, rename, remove, search, refresh };
  for (const key of Object.keys(state))
    Object.defineProperty(result, key, {
      enumerable: true,
      get: () => state[key as keyof ChatThreadsState<Chat>],
    });
  return result as ChatThreadsResult<Chat>;
}
