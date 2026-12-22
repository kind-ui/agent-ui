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

/**
 * What to send for a person's action on a surface: `chat.sendMessage(surfaceAction(message, messageId))`.
 * The action's `userMessage`, when it has one, is the message's text, so the person sees what they sent.
 */
export function surfaceAction(message: SurfaceActionMessage, messageId: string) {
  const { userMessage } = message.action;
  return {
    parts: [
      ...(userMessage ? [{ type: "text" as const, text: userMessage }] : []),
      { type: "data-a2ui-action" as const, data: { messageId, message } satisfies SurfaceAction },
    ],
  };
}
