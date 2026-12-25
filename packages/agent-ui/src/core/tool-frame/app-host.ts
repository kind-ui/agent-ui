import { type JsonRpcMessage, webUrl } from "../sandbox.js";

/** The MCP Apps specification version Tool Frame follows. */
export const MCP_APPS_VERSION = "2026-01-26";

/** What a View asks the host for, which a person approves first. */
export type FrameRequest =
  | { kind: "tool"; name: string; arguments: Record<string, unknown> }
  | { kind: "message"; text: string }
  | { kind: "link"; url: string };

/** A JSON-RPC error to answer a request with, like a denial. */
export class FrameRequestError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

export type AppHostConfig = {
  post: (message: JsonRpcMessage) => void;
  /** Which requests the host can carry out: tool calls without `onToolCall` and messages without `onMessage` can't. */
  capabilities: () => { tools: boolean; messages: boolean };
  /** The `hostContext` the View starts with. */
  hostContext: () => Record<string, unknown>;
  /** Carries out a request once a person approved it; rejects with a `FrameRequestError` when they didn't. */
  handle: (request: FrameRequest) => Promise<unknown>;
  onInitialized: () => void;
  onSize: (height: number) => void;
  /** Takes the display mode the View asked for, `inline` or `fullscreen`, and settles on the one it's shown in. */
  displayMode: (mode: unknown) => Promise<"inline" | "fullscreen">;
};

export type AppHost = {
  /** Takes a message from the View, already checked to come from its window and origin. */
  receive: (message: JsonRpcMessage) => void;
  /** Sends a notification, only once the View said it's initialized: before that, it's dropped. */
  notify: (method: string, params: unknown) => void;
  /** Whether the View said it's initialized. */
  readonly initialized: boolean;
  /** Tells the View it's about to go, without waiting for its answer, and posts nothing after. */
  teardown: (reason: string) => void;
};

const METHOD_NOT_FOUND = -32601;
const INVALID_PARAMS = -32602;
const INTERNAL_ERROR = -32603;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isId = (id: unknown): id is string | number =>
  typeof id === "string" || (typeof id === "number" && Number.isFinite(id));

// `content` is one block in the spec, and an array of them in the SDK's later shape.
const messageText = (content: unknown): string =>
  (Array.isArray(content) ? content : [content])
    .filter((block) => isRecord(block) && block.type === "text" && typeof block.text === "string")
    .map((block) => (block as { text: string }).text)
    .join("\n");

// A person reads the whole request before approving it, so longer ones are refused rather than cut short.
const MAX_SHOWN = 1000;

// Structured clone carries values JSON can't write, like a BigInt.
const json = (value: unknown): string | undefined => {
  try {
    return JSON.stringify(value);
  } catch {
    return undefined;
  }
};

/**
 * Reads a View request into one a person approves, or `undefined` when its params are malformed or too long to show
 * whole. A link must be `http:` or `https:` without credentials, and reads in its normalized form.
 */
const frameRequest = (method: string, params: unknown): FrameRequest | undefined => {
  const values = isRecord(params) ? params : {};
  if (method === "tools/call") {
    const { name, arguments: args = {} } = values;
    if (typeof name !== "string" || !name || !isRecord(args)) return undefined;
    const shown = json(args);
    return shown !== undefined && name.length + shown.length <= MAX_SHOWN
      ? { kind: "tool", name, arguments: args }
      : undefined;
  }
  if (method === "ui/message") {
    const text = messageText(values.content);
    return values.role === "user" && text && text.length <= MAX_SHOWN ? { kind: "message", text } : undefined;
  }
  const url = typeof values.url === "string" ? webUrl(values.url) : undefined;
  return url && url.href.length <= MAX_SHOWN ? { kind: "link", url: url.href } : undefined;
};

const REQUESTS = new Set(["tools/call", "ui/message", "ui/open-link"]);

/**
 * The host side of an MCP Apps View (spec 2026-01-26): answers `ui/initialize`, `ping` and display mode requests,
 * hands tool calls, messages and links to `handle`, and reports `initialized` and size changes. Anything else gets
 * "Method not found", a request before `ui/initialize` or one the host can't carry out included.
 */
export function createAppHost(config: AppHostConfig): AppHost {
  let answered = false;
  let initialized = false;
  let closed = false;

  // Nothing reaches a view once it's torn down, not even an answer that was still on its way.
  const post = (message: JsonRpcMessage) => {
    if (!closed) config.post(message);
  };
  const reply = (id: string | number, result: unknown) => post({ jsonrpc: "2.0", id, result });
  const fail = (id: string | number, code: number, message: string) =>
    post({ jsonrpc: "2.0", id, error: { code, message } });

  const request = (id: string | number, method: string, params: unknown) => {
    if (method === "ui/initialize") {
      answered = true;
      const { tools } = config.capabilities();
      reply(id, {
        protocolVersion: MCP_APPS_VERSION,
        hostInfo: { name: "agent-ui", version: "1" },
        hostCapabilities: { openLinks: {}, ...(tools && { serverTools: {} }) },
        hostContext: config.hostContext(),
      });
      return;
    }
    if (method === "ping") return reply(id, {});
    if (answered && method === "ui/request-display-mode") {
      config.displayMode(isRecord(params) ? params.mode : undefined).then(
        (mode) => reply(id, { mode }),
        () => reply(id, { mode: "inline" }),
      );
      return;
    }
    if (!answered || !REQUESTS.has(method)) return fail(id, METHOD_NOT_FOUND, "Method not found");
    const { tools, messages } = config.capabilities();
    if ((method === "tools/call" && !tools) || (method === "ui/message" && !messages)) {
      return fail(id, METHOD_NOT_FOUND, "Method not found");
    }
    const asked = frameRequest(method, params);
    if (!asked) return fail(id, INVALID_PARAMS, "Invalid params");
    config.handle(asked).then(
      (result) => reply(id, result ?? {}),
      (error: unknown) =>
        error instanceof FrameRequestError
          ? fail(id, error.code, error.message)
          : fail(id, INTERNAL_ERROR, error instanceof Error ? error.message : "Request failed"),
    );
  };

  const notification = (method: string, params: unknown) => {
    if (method === "ui/notifications/initialized" && answered && !initialized) {
      initialized = true;
      config.onInitialized();
    } else if (method === "ui/notifications/size-changed" && isRecord(params)) {
      const { height } = params;
      if (typeof height === "number" && Number.isFinite(height) && height >= 0)
        config.onSize(Math.ceil(height));
    }
  };

  return {
    receive: (message) => {
      const { id, method, params } = message;
      // Answers to our own requests, like teardown's, carry no method; nothing waits on them.
      if (typeof method !== "string") return;
      if (id === undefined) notification(method, params);
      else if (isId(id)) request(id, method, params);
    },
    notify: (method, params) => {
      if (initialized) post({ jsonrpc: "2.0", method, params });
    },
    get initialized() {
      return initialized;
    },
    teardown: (reason) => {
      if (initialized)
        post({ jsonrpc: "2.0", id: "teardown", method: "ui/resource-teardown", params: { reason } });
      closed = true;
    },
  };
}
