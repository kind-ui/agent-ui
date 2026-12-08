import type { ChatLike } from "@kind-ui/agent-ui/adapters/ai-sdk";
import {
  type ChatThreadsOptions,
  type ChatThreadsState,
  createChatThreads,
  type ChatThreads as Threads,
} from "@kind-ui/agent-ui/adapters/ai-sdk/threads";
import type { ComponentProps } from "svelte";
import { untrack } from "svelte";
import { createSubscriber } from "svelte/reactivity";
import type { ThreadList } from "../thread-list/index.js";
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

type Wired =
  | "threads"
  | "value"
  | "status"
  | "onSelect"
  | "onNew"
  | "onRename"
  | "onDelete"
  | "onLoadMore"
  | "hasMore";
type ListProps = ComponentProps<typeof ThreadList>;

export type ChatThreadsProps = {
  [Key in keyof ListProps as Key extends Wired ? never : Key]: ListProps[Key];
} & {
  /** `useChatThreads()`'s return. */
  threads: ChatThreadsResult<unknown>;
};

/** What `useChatThreads` returns: the threads now, read reactively, and what to do with them. */
export type ChatThreadsResult<Chat> = Readonly<ChatThreadsState<Chat>> &
  Omit<Threads<Chat>, "get" | "subscribe" | "destroy">;

/**
 * Threads over your chat store, a chat per thread you open, so a run keeps going when the person switches. `chat`
 * makes a thread's `new Chat({ id, messages, transport })` from `@ai-sdk/svelte`. Its fields are getters: pass
 * `threads.chat` to `ChatConversation` and `ChatComposer`, and the result to `ChatThreads`. The options are read once.
 */
export function useChatThreads<UI extends UIMessage, Chat extends ChatLike<UI>>(
  options: ChatThreadsOptions<UI, Chat>,
): ChatThreadsResult<Chat> {
  const threads = createChatThreads<UI, Chat>(options, watchChat);
  // Subscribed while something reads the threads, so they stop watching the chats once nothing does.
  const subscribe = createSubscriber((update) => threads.subscribe(update));
  const { rename, remove, refresh } = threads;
  // Called from an effect, these would otherwise track every new thread's messages they read.
  const result = {
    open: (id: string) => untrack(() => threads.open(id)),
    create: () => untrack(() => threads.create()),
    search: threads.search && ((query: string) => untrack(() => threads.search?.(query))),
    rename,
    remove,
    refresh,
  };
  for (const key of Object.keys(threads.get()))
    Object.defineProperty(result, key, {
      enumerable: true,
      get: () => {
        subscribe();
        return threads.get()[key as keyof ChatThreadsState<Chat>];
      },
    });
  return result as ChatThreadsResult<Chat>;
}
