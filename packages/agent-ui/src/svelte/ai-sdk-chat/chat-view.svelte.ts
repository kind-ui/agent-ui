import type {
  ChatActions,
  ChatLike,
  ChatView,
  ChatViewOptions,
  ChatViewState,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import { chatViewFor, isRunning } from "@kind-ui/agent-ui/adapters/ai-sdk/internal";
import { createSubscriber } from "svelte/reactivity";
import { chatActions, type UIMessage } from "./view.js";

type Changing = { subscribe(update: () => void): () => void };

// One per view or chat, so a component given another chat follows that chat and its view.
const subscribers = new WeakMap<Changing, () => void>();
const changesOf = (source: Changing) => {
  let changes = subscribers.get(source);
  if (!changes) {
    changes = createSubscriber((update) => source.subscribe(update));
    subscribers.set(source, changes);
  }
  return changes;
};

/** Reads a chat that isn't reactive but has `subscribe`, as an ACP chat, so it's followed; returns the chat. */
export const followChat = <Chat extends object>(chat: Chat): Chat => {
  if (typeof (chat as Partial<Changing>).subscribe === "function") changesOf(chat as unknown as Changing)();
  return chat;
};

/** What `useChatView` returns: the chat as the components show it, read reactively, and its handlers. */
export interface ChatViewResult<UI extends UIMessage = UIMessage> extends Readonly<ChatViewState<UI>> {
  /** Stable for the component's life; each reads the chat when called. */
  actions: ChatActions;
}

/**
 * Maps `new Chat()` from `@ai-sdk/svelte` for the components. Its fields are getters, so read them in markup or a
 * `$derived`. Every component given the same chat shares one view.
 */
export function useChatView<UI extends UIMessage>(
  chat: () => ChatLike<UI>,
  options?: ChatViewOptions<UI> | (() => ChatViewOptions<UI> | undefined),
): ChatViewResult<UI> {
  const settings = typeof options === "function" ? options : () => options;
  // Earlier messages keep their objects, so a streamed chunk changes only the last. The view changes without the
  // chat when a steer is sent.
  const read = $derived.by(() => {
    const view = chatViewFor(followChat(chat()), settings());
    changesOf(view as ChatView<never>)();
    return view.read(chat());
  });
  const messages = $derived(read.messages);
  const queued = $derived(chatViewFor(chat()).queued(followChat(chat())));
  // Read from the chat itself, so reading them doesn't map the messages.
  const status = $derived(followChat(chat()).status);
  const running = $derived(isRunning(status));
  return {
    get messages() {
      return messages;
    },
    get activityStatus() {
      return read.activityStatus;
    },
    get status() {
      return status;
    },
    get running() {
      return running;
    },
    get queued() {
      return queued;
    },
    get connection() {
      return read.connection;
    },
    actions: chatActions(chat),
  };
}
