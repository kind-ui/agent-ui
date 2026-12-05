import type {
  ChatActions,
  ChatLike,
  ChatViewOptions,
  ChatViewState,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import { createSubscriber } from "svelte/reactivity";
import { chatActions, isRunning, type UIMessage, viewOf } from "./view.js";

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
  // The view changes without the chat when a steer is sent.
  const changes = createSubscriber((update) => viewOf(chat()).subscribe(update));
  // Earlier messages keep their objects, so a streamed chunk changes only the last.
  const read = $derived.by(() => {
    changes();
    return viewOf(chat(), settings()).read(chat());
  });
  const messages = $derived(read.messages);
  const queued = $derived(viewOf(chat()).queued(chat()));
  // Read from the chat itself, so reading them doesn't map the messages.
  const status = $derived(chat().status);
  const running = $derived(isRunning(status));
  return {
    get messages() {
      return messages;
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
    actions: chatActions(chat),
  };
}
