// biome-ignore lint/suspicious/noTsIgnore: `ai` resolves when installed, so `@ts-expect-error` would fail.
/** @ts-ignore `ai` is an optional peer; without it these types are `any`. Kept in the emitted `.d.ts`. */
import type { UIMessage } from "ai";
import type { ChatActions, ChatLike } from "./chat.js";

/** What the Stop button sends your stop endpoint: the chat, and the answer so far to save. */
export interface ChatStopRequest<UI extends UIMessage = UIMessage> {
  chatId: string;
  /** The last message, when it's the assistant's: the partial answer the run streamed. */
  message: UI | undefined;
}

export interface ChatConnectionOptions<UI extends UIMessage = UIMessage> {
  /**
   * Your stop endpoint, called when the person presses Stop, before `chat.stop()`. With resumable streams `stop()`
   * only disconnects, so the server saves `message`, cancels the run and clears the chat's active stream. A rejection
   * reaches the Stop button after the chat has stopped.
   */
  stop?: (request: ChatStopRequest<UI>) => unknown;
  /** The `fetch` the transport's requests go through. Defaults to the global one. */
  fetch?: typeof globalThis.fetch;
}

/** Where the chat's stream stands, as Connection Status takes it. */
export interface ChatConnectionState {
  /** `reconnecting` while the transport reconnects; `offline` once a dropped stream ended the turn in an error. */
  state: "online" | "reconnecting" | "offline";
  /** A stream picked up after a reconnect or a reload and hasn't streamed yet. */
  resuming: boolean;
}

export interface ChatConnection<UI extends UIMessage = UIMessage> {
  /**
   * Pass it to the chat's transport: `new WorkflowChatTransport({ fetch: connection.fetch })`, or
   * `new DefaultChatTransport({ fetch: connection.fetch })` with `resume: true`. A `GET` is the transport resuming the
   * stream; every other request sends.
   */
  readonly fetch: typeof globalThis.fetch;
  /**
   * Where the stream stands for `chat`, whose status tells a dropped turn from a running one. With `listener`, also
   * subscribes it, once however often it's passed, as the chat view does.
   */
  read(chat: Pick<ChatLike<UI>, "status">, listener?: () => void): ChatConnectionState;
  /** Calls `listener` when `read` would return something else. Returns a function that stops it. */
  subscribe(listener: () => void): () => void;
  /** Resumes the stream through `chat.resumeStream()`, after a Stop too: Connection Status's Retry. */
  reconnect(chat: Pick<ChatLike<UI>, "resumeStream">): Promise<void>;
  /**
   * The chat view's handlers for `chat`, with the connection's: Stop calls the `stop` option with the partial answer
   * first and refuses to resume until the next send or `reconnect`, and Retry on a turn whose stream dropped resumes
   * rather than asking again. The chat view calls it.
   */
  actions(chat: ChatLike<UI>, actions: ChatActions): ChatActions;
}

const abortError = () => new DOMException("The person stopped the chat", "AbortError");
const aborted = (error: unknown) => (error as { name?: unknown } | undefined)?.name === "AbortError";

// The response with a body that reports its first bytes, its end, and a read that fails.
function watchBody(
  response: Response,
  on: { first(): void; end(): void; broken(error: unknown): void },
): Response {
  const { body } = response;
  if (!body) return response;
  const reader = body.getReader();
  let first = true;
  // The chat cancels the body itself once it has read a turn's error chunk, so a read that was waiting then ends
  // with nothing to report: the turn's error is the message's, not the connection's.
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      let result: ReadableStreamReadResult<Uint8Array>;
      try {
        result = await reader.read();
      } catch (error) {
        if (cancelled) return;
        if (aborted(error)) on.end();
        else on.broken(error);
        return controller.error(error);
      }
      if (cancelled) return;
      if (result.done) {
        on.end();
        return controller.close();
      }
      if (first) {
        first = false;
        on.first();
      }
      controller.enqueue(result.value);
    },
    cancel: (reason) => {
      cancelled = true;
      on.end();
      return reader.cancel(reason);
    },
  });
  return new Response(stream, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

/**
 * Follows a resumable or durable chat's stream through the `fetch` its transport makes, for Connection Status, and
 * sends Stop to your stop endpoint. The AI SDK and the Workflow SDK reconnect; this only watches them do it. Make one
 * per chat, before its transport.
 */
export function createChatConnection<UI extends UIMessage = UIMessage>(
  options: ChatConnectionOptions<UI> = {},
): ChatConnection<UI> {
  const listeners = new Set<() => void>();
  // `reconnecting` from a resume request until its stream answers, `resuming` until that stream's first bytes.
  let phase: "idle" | "reconnecting" | "resuming" = "idle";
  // A stream broke or was resumed in this turn, so the turn's error is the connection's.
  let dropped = false;
  // A stream has run on this page, so a resume request is a reconnect rather than a reload's first look.
  let streamed = false;
  // The person pressed Stop: no resume until the next send.
  let halted = false;

  const set = (next: typeof phase, drop = dropped) => {
    if (next === phase && drop === dropped) return;
    phase = next;
    dropped = drop;
    for (const listener of listeners) listener();
  };

  const request = async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const resume = method === "GET";
    const base = options.fetch ?? globalThis.fetch;
    if (!resume) {
      halted = false;
      streamed = true;
      set("idle", false);
      // A request that fails before it answers sent nothing, so there's nothing to resume.
      return watchBody(await base(input, init), { first() {}, end() {}, broken: () => set("idle", true) });
    }
    if (halted) throw abortError();
    if (streamed) set("reconnecting", true);
    let response: Response;
    try {
      response = await base(input, init);
    } catch (error) {
      set("idle", aborted(error) ? dropped : true);
      throw error;
    }
    // 204: there's no active stream to resume.
    if (!response.ok || !response.body || response.status === 204) {
      set("idle", response.ok ? dropped : true);
      return response;
    }
    streamed = true;
    set("resuming");
    return watchBody(response, {
      first: () => set("idle", false),
      end: () => set("idle"),
      broken: () => set("idle", true),
    });
  };

  const connection: ChatConnection<UI> = {
    fetch: request as typeof globalThis.fetch,
    read(chat, listener) {
      if (listener) listeners.add(listener);
      if (phase === "reconnecting") return { state: "reconnecting", resuming: false };
      if (dropped && chat.status === "error") return { state: "offline", resuming: false };
      return { state: "online", resuming: phase === "resuming" };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async reconnect(chat) {
      halted = false;
      await chat.resumeStream?.();
    },
    actions(chat, actions) {
      return {
        ...actions,
        async stop() {
          // Your endpoint gets the answer so far before the chat stops reading it.
          let told: unknown;
          if (chat.status === "submitted" || chat.status === "streaming") {
            halted = true;
            set("idle");
            const last = chat.messages.at(-1);
            told = (async () =>
              options.stop?.({ chatId: chat.id, message: last?.role === "assistant" ? last : undefined }))();
          }
          try {
            await actions.stop();
          } finally {
            await told;
          }
        },
        // A stream that dropped is still running on the server: resume it rather than ask again.
        retry: (id) =>
          connection.read(chat).state === "offline" ? connection.reconnect(chat) : actions.retry(id),
      };
    },
  };
  return connection;
}
