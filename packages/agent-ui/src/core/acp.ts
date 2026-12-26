/// <reference lib="esnext.disposable" preserve="true" />

import {
  type ClientRequestHandlersByMethod,
  type ContentBlock,
  type CursorUpdate,
  client,
  type InitializeResponse,
  type NewSessionRequest,
  type NewSessionResponse,
  PROTOCOL_VERSION,
  type PromptResponse,
  RequestError,
  type RequestPermissionRequest,
  type SessionNotification,
  type Stream,
} from "@agentclientprotocol/sdk/unstable";

export { ndJsonStream } from "@agentclientprotocol/sdk/unstable";

export interface AcpBackendOptions {
  /** Receives the agent's updates in wire order, including updates from its subagents. */
  onUpdate?(notification: SessionNotification): void;
  /** Returns an offered option ID, or `undefined` to cancel. No option is selected by default. */
  onPermission?(
    request: RequestPermissionRequest,
    signal: AbortSignal,
  ): string | undefined | PromiseLike<string | undefined>;
  /** Host-owned terminal operations. No terminal capability is advertised without them. */
  terminal?: Pick<
    ClientRequestHandlersByMethod,
    "terminal/create" | "terminal/output" | "terminal/release" | "terminal/wait_for_exit" | "terminal/kill"
  >;
}

export interface AcpBackend {
  /** Negotiates ACP v1 once for this connection. */
  initialize(): Promise<InitializeResponse>;
  /** Tells the agent to start an authentication method the user selected. */
  authenticate(methodId: string): Promise<void>;
  /** Starts an independent session in the host-selected working directory. */
  open(request: NewSessionRequest): Promise<NewSessionResponse>;
  /** Runs one prompt. A session must finish its current turn before taking another. */
  prompt(sessionId: string, content: ContentBlock[]): Promise<PromptResponse>;
  /** Sends ACP's cancel notification. Wait for the prompt to finish before sending again. */
  cancel(sessionId: string): Promise<void>;
  /** Finds an advertised fork point relative to a message. */
  forkCursor(
    sessionId: string,
    messageId: string,
    position: "before" | "after",
    type?: "user_message" | "agent_message",
  ): string | undefined;
  /** Copies an advertised point in history without running any historical prompts again. */
  fork(sessionId: string, cursorId: string): Promise<NewSessionResponse>;
  /** Closes the connection and rejects outstanding protocol requests. */
  close(): void;
}

interface Session {
  request: NewSessionRequest;
  cursors: Map<string, CursorUpdate>;
  turn?: AbortController;
}

/**
 * Speaks ACP v1 to an agent over `stream` as a client: it negotiates once, keeps each session's fork points and settles
 * permission requests through `onPermission`.
 */
export function createAcpBackend(stream: Stream, options: AcpBackendOptions = {}): AcpBackend {
  const sessions = new Map<string, Session>();
  const parents = new Map<string, string>();
  const activeTurn = (id: string) => {
    const visited = new Set<string>();
    while (!visited.has(id)) {
      visited.add(id);
      const current = sessions.get(id);
      if (current) return current.turn;
      const parent = parents.get(id);
      if (parent === undefined) break;
      id = parent;
    }
    return undefined;
  };
  const session = (id: string) => {
    const found = sessions.get(id);
    if (!found) throw new Error(`Unknown ACP session: ${id}`);
    return found;
  };
  let app = client()
    .onNotification("session/update", ({ params }) => {
      const { sessionId, update } = params;
      if (update.sessionUpdate === "subagent_update" && (sessions.has(sessionId) || parents.has(sessionId)))
        parents.set(update.sessionId, sessionId);
      const cursors = sessions.get(sessionId)?.cursors;
      if (cursors && update.sessionUpdate === "cursor_update") {
        const previous = cursors.get(update.cursorId);
        const anchor = previous?.anchor ?? update.anchor;
        const capabilities = update.capabilities === undefined ? previous?.capabilities : update.capabilities;
        cursors.set(update.cursorId, {
          ...update,
          ...(anchor && { anchor }),
          ...(capabilities !== undefined && { capabilities }),
        });
      }
      options.onUpdate?.(params);
    })
    .onRequest("session/request_permission", async ({ params, signal }) => {
      const turn = activeTurn(params.sessionId);
      const cancelled = { outcome: { outcome: "cancelled" as const } };
      if (!turn || !options.onPermission) return cancelled;
      const permissionSignal = AbortSignal.any([signal, turn.signal]);
      if (permissionSignal.aborted) return cancelled;
      const { promise, resolve } = Promise.withResolvers<undefined>();
      const abort = () => resolve(undefined);
      permissionSignal.addEventListener("abort", abort, { once: true });
      try {
        const optionId = await Promise.race([options.onPermission(params, permissionSignal), promise]);
        if (
          permissionSignal.aborted ||
          optionId === undefined ||
          !params.options.some((option) => option.optionId === optionId)
        )
          return cancelled;
        return { outcome: { outcome: "selected", optionId } };
      } finally {
        permissionSignal.removeEventListener("abort", abort);
      }
    });
  if (options.terminal) {
    const terminal = options.terminal;
    app = app
      .onRequest("terminal/create", (request) => {
        const turn = activeTurn(request.params.sessionId);
        if (!turn || turn.signal.aborted) throw RequestError.invalidParams();
        return terminal["terminal/create"](request);
      })
      .onRequest("terminal/output", terminal["terminal/output"])
      .onRequest("terminal/release", terminal["terminal/release"])
      .onRequest("terminal/wait_for_exit", terminal["terminal/wait_for_exit"])
      .onRequest("terminal/kill", terminal["terminal/kill"]);
  }
  const connection = app.connect(stream);
  const { agent } = connection;
  let initializing: Promise<InitializeResponse> | undefined;
  const initialize = () =>
    (initializing ??= agent
      .request("initialize", {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {
          terminal: options.terminal !== undefined,
          plan: {},
          subagents: {},
          session: { cursors: {} },
        },
      })
      .then((response) => {
        if (response.protocolVersion !== PROTOCOL_VERSION)
          throw new Error(`Unsupported ACP protocol version: ${response.protocolVersion}`);
        return response;
      }));

  return {
    initialize,
    async authenticate(methodId) {
      const { authMethods } = await initialize();
      const method = authMethods?.find((method) => method.id === methodId);
      if (!method || ("type" in method && method.type === "terminal"))
        throw new Error("This sign-in method is not offered over ACP");
      await agent.request("authenticate", { methodId });
    },
    async open(request) {
      const setup = structuredClone(request);
      await initialize();
      const response = await agent.request("session/new", setup);
      sessions.set(response.sessionId, { request: setup, cursors: new Map() });
      return response;
    },
    async prompt(sessionId, content) {
      const current = session(sessionId);
      if (current.turn) throw new Error(`ACP session already has an active turn: ${sessionId}`);
      const turn = new AbortController();
      current.turn = turn;
      try {
        return await agent.request("session/prompt", { sessionId, prompt: content });
      } finally {
        turn.abort();
        delete current.turn;
      }
    },
    async cancel(sessionId) {
      const turn = session(sessionId).turn;
      if (!turn || turn.signal.aborted) return;
      turn.abort();
      await agent.notify("session/cancel", { sessionId });
    },
    forkCursor(sessionId, messageId, position, type) {
      let found: string | undefined;
      for (const cursor of session(sessionId).cursors.values()) {
        const { anchor } = cursor;
        if (
          cursor.capabilities?.fork &&
          anchor &&
          (type === undefined || anchor.type === type) &&
          "messageId" in anchor &&
          anchor.messageId === messageId &&
          anchor.position === position
        ) {
          if (found !== undefined) return undefined;
          found = cursor.cursorId;
        }
      }
      return found;
    },
    async fork(sessionId, cursorId) {
      const source = session(sessionId);
      const init = await initialize();
      if (!init.agentCapabilities?.sessionCapabilities?.fork)
        throw new Error("The ACP agent does not support session forks");
      if (!source.cursors.get(cursorId)?.capabilities?.fork)
        throw new Error(`ACP agent has not advertised a forkable cursor: ${cursorId}`);
      const response = await agent.request("session/fork", { ...source.request, sessionId, cursorId });
      sessions.set(response.sessionId, { request: source.request, cursors: new Map() });
      return response;
    },
    close() {
      for (const { turn } of sessions.values()) turn?.abort();
      connection.close();
      sessions.clear();
      parents.clear();
    },
  };
}
