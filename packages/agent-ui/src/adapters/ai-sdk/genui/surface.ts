// The parts generative UI adds to an AI SDK chat: `data-a2ui` (one surface), `data-a2ui-error` (a block the server
// rejected) and `data-a2ui-action` (a person's action, sent back). The server subpath writes and reads them.

/** One A2UI v1.0 agent-to-renderer message: `createSurface`, `updateComponents`, `updateDataModel` or `deleteSurface`. */
export type SurfaceMessage = { version: "1.0" } & Record<string, unknown>;

/**
 * A `data-a2ui` part's data, whose part id is the surface id. The server writes the part again as the surface
 * streams; each write keeps the earlier messages as they were and adds new ones after them, so a renderer can
 * apply only the messages past the ones it has.
 */
export interface SurfaceData {
  surfaceId: string;
  messages: SurfaceMessage[];
}

/** A `data-a2ui-error` part's data: a block the server rejected, in its place in the answer. */
export interface SurfaceError {
  message: string;
}

/** A2UI v1.0's renderer-to-agent `action` message: a person pressed a control whose action is an event. */
export interface SurfaceActionMessage {
  version: "1.0";
  action: {
    name: string;
    surfaceId: string;
    sourceComponentId: string;
    timestamp: string;
    context: Record<string, unknown>;
    userMessage?: string;
    catalogId?: string;
    metadata?: Record<string, unknown>;
  };
}

/** A `data-a2ui-action` part's data: the action, and the id of the assistant message whose surface sent it. */
export interface SurfaceAction {
  messageId: string;
  message: SurfaceActionMessage;
}

/** The data parts generative UI adds, for a chat's `UIMessage` type: `UIMessage<Metadata, SurfaceDataTypes>`. */
export type SurfaceDataTypes = {
  a2ui: SurfaceData;
  "a2ui-error": SurfaceError;
  "a2ui-action": SurfaceAction;
};

/** The message `surfaceAction` makes, as `sendMessage` takes it. */
export interface SurfaceActionSend {
  parts: ({ type: "text"; text: string } | { type: "data-a2ui-action"; data: SurfaceAction })[];
}

/**
 * What to send for a person's action on a surface, given the event a `Surface` hands its `onAction` and the id of the
 * assistant message the surface is in: `chat.sendMessage(surfaceAction(action, messageId))`. The action's
 * `userMessage`, when it has one, is the message's text, so the person sees what they sent.
 */
export function surfaceAction(action: SurfaceActionMessage["action"], messageId: string): SurfaceActionSend {
  return {
    parts: [
      ...(action.userMessage ? [{ type: "text" as const, text: action.userMessage }] : []),
      { type: "data-a2ui-action" as const, data: { messageId, message: { version: "1.0", action } } },
    ],
  };
}

/** A chat, as far as `surfaceState` reads it: `useChat()`'s return or an AI SDK `Chat`. */
export interface SurfaceChat {
  messages: readonly { id: string; role: string }[];
  status: string;
  sendMessage(message: SurfaceActionSend): unknown;
}

/**
 * What a `data-a2ui` part's `Surface` takes from the chat, given the part's `id` (`<message id>:<index>`, as a data
 * renderer gets it). Only a surface in the newest assistant message takes input: one in an earlier answer is
 * `readOnly`, which the server checks too. It's `streaming` while that answer streams, and `onAction` sends an action
 * as `surfaceAction` makes it, resolving once the reply ends, so the surface's buttons wait until then.
 */
export function surfaceState(chat: SurfaceChat, id: string) {
  const piece = id.slice(0, id.lastIndexOf(":"));
  // An answer the AI SDK split around a steer renders its pieces as `<message id>:<piece>`.
  const message = chat.messages.find((each) => piece === each.id || piece.startsWith(`${each.id}:`));
  const messageId = message?.id ?? piece;
  const newest = chat.messages.findLast((each) => each.role === "assistant");
  const live = newest !== undefined && newest.id === messageId;
  return {
    messageId,
    readOnly: !live,
    streaming: live && chat.status === "streaming" && chat.messages.at(-1)?.id === messageId,
    onAction: (action: SurfaceActionMessage["action"]) => chat.sendMessage(surfaceAction(action, messageId)),
  };
}
