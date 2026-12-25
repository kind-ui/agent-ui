import { toolApprovalWithRules } from "@kind-ui/agent-ui/adapters/ai-sdk";
import type { SurfaceDataTypes } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui";
import {
  AbstractChat,
  type ChatInit,
  type ChatState,
  type ChatStatus,
  type ChatTransport,
  createAgentUIStream,
  type Experimental_Steering,
  experimental_createSteering,
  type InferUITools,
  jsonSchema,
  type ToolApprovalConfiguration,
  ToolLoopAgent,
  tool,
  type UIDataTypes,
  type UIMessage,
} from "ai";
import { convertArrayToReadableStream, MockLanguageModelV4 } from "ai/test";

type StreamResult = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>;
type LanguageModelV4StreamPart = StreamResult["stream"] extends ReadableStream<infer Part> ? Part : never;

export type ScriptName =
  | "text"
  | "reasoning"
  | "tool"
  | "approval"
  | "auto-approval"
  | "denial"
  | "always"
  | "tool-error"
  | "sources"
  | "preliminary"
  | "provider"
  | "tool-fail"
  | "terminal"
  | "patch"
  | "weather"
  | "render"
  | "hidden"
  | "client"
  | "endless"
  | "waiting"
  | "thinking"
  | "fail";

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
};

const finish = (unified: "stop" | "tool-calls"): LanguageModelV4StreamPart => ({
  type: "finish",
  finishReason: { unified, raw: unified },
  usage,
});

export function textChunks(text: string, id = "t1"): LanguageModelV4StreamPart[] {
  const words = text.split(/(?<= )/);
  return [
    { type: "text-start", id },
    ...words.map((delta): LanguageModelV4StreamPart => ({ type: "text-delta", id, delta })),
    { type: "text-end", id },
  ];
}

let calls = 0;

function call(toolName: string, input: unknown): () => LanguageModelV4StreamPart[] {
  return () => streamCall(toolName, input, `call-${toolName}-${++calls}`);
}

function streamCall(toolName: string, input: unknown, toolCallId: string): LanguageModelV4StreamPart[] {
  const json = JSON.stringify(input);
  return [
    { type: "tool-input-start", id: toolCallId, toolName },
    { type: "tool-input-delta", id: toolCallId, delta: json.slice(0, 8) },
    { type: "tool-input-delta", id: toolCallId, delta: json.slice(8) },
    { type: "tool-input-end", id: toolCallId },
    { type: "tool-call", toolCallId, toolName, input: json },
  ];
}

const reply = "Merged branches are cleaned up. ";

export const SIGN_IN_PATCH = [
  "--- a/src/sign-in.ts",
  "+++ b/src/sign-in.ts",
  "@@ -1,3 +1,3 @@",
  " export function signIn() {",
  "-  return false;",
  "+  return true;",
  " }",
  "",
].join("\n");

const object = <T>(properties: Record<keyof T, { type: string }>) =>
  jsonSchema<T>({ type: "object", properties });

const scripts: Record<
  Exclude<ScriptName, "fail" | "endless" | "waiting" | "thinking">,
  LanguageModelV4StreamPart[] | (() => LanguageModelV4StreamPart[])
> = {
  text: [...textChunks("Here is a short answer in a few words. ")],
  reasoning: [
    { type: "reasoning-start", id: "r1" },
    { type: "reasoning-delta", id: "r1", delta: "Check the branches first. " },
    { type: "reasoning-end", id: "r1" },
    ...textChunks("Two branches are merged. "),
  ],
  tool: call("read_file", { path: "src/sign-in.ts" }),
  approval: call("delete_branch", { name: "feature/login" }),
  always: call("search_docs", { query: "approvals" }),
  "auto-approval": call("run_tests", { filter: "auth" }),
  denial: call("drop_table", { table: "users" }),
  "tool-error": call("fetch_url", { url: "https://example.com" }),
  preliminary: call("watch_build", { id: "b1" }),
  provider: [
    {
      type: "tool-call",
      toolCallId: "call-web",
      toolName: "web_search",
      input: '{"query":"docs"}',
      providerExecuted: true,
      dynamic: true,
    },
    {
      type: "tool-result",
      toolCallId: "call-web",
      toolName: "web_search",
      result: { hits: 3 },
      dynamic: true,
    },
    ...textChunks("Found three pages. "),
  ],
  "tool-fail": call("read_file", { path: "src/sign-in.ts" }),
  terminal: call("run_command", { command: "npm test" }),
  patch: call("apply_patch", { path: "src/sign-in.ts", patch: SIGN_IN_PATCH }),
  weather: call("get_weather", { city: "Lisbon" }),
  render: call("lookup_user", { email: "ada@example.com" }),
  hidden: call("log_event", { name: "asked" }),
  client: call("pick_color", { prompt: "Which color?" }),
  sources: [
    { type: "source", sourceType: "url", id: "s1", url: "https://example.com/docs", title: "Docs" },
    ...textChunks("See the docs. "),
  ],
};

export const tools = {
  read_file: tool({
    title: "Read a file",
    description: "Reads a file.",
    inputSchema: jsonSchema<{ path: string }>({ type: "object", properties: { path: { type: "string" } } }),
    execute: async ({ path }) => ({ path, content: "export function signIn() {}" }),
  }),
  delete_branch: tool({
    description: "Deletes a branch.",
    inputSchema: jsonSchema<{ name: string }>({ type: "object", properties: { name: { type: "string" } } }),
    execute: async ({ name }) => ({ deleted: name }),
  }),
  run_tests: tool({
    description: "Runs the tests.",
    inputSchema: jsonSchema<{ filter: string }>({
      type: "object",
      properties: { filter: { type: "string" } },
    }),
    execute: async () => ({ passed: 12, failed: 0 }),
  }),
  search_docs: tool({
    title: "Search the docs",
    description: "Searches the docs.",
    inputSchema: jsonSchema<{ query: string }>({ type: "object", properties: { query: { type: "string" } } }),
    execute: async ({ query }) => ({ query, hits: 3 }),
  }),
  drop_table: tool({
    description: "Drops a table.",
    inputSchema: jsonSchema<{ table: string }>({ type: "object", properties: { table: { type: "string" } } }),
    execute: async ({ table }) => ({ dropped: table }),
  }),
  watch_build: tool({
    description: "Watches a build.",
    inputSchema: jsonSchema<{ id: string }>({ type: "object", properties: { id: { type: "string" } } }),
    async *execute() {
      yield { progress: 50 };
      yield { progress: 100 };
    },
  }),
  tail_log: tool({
    description: "Shows the end of a log file.",
    inputSchema: object<{ file: string }>({ file: { type: "string" } }),
    execute: async () => ({ lines: "" }),
  }),
  run_command: tool({
    description: "Runs a shell command.",
    inputSchema: object<{ command: string }>({ command: { type: "string" } }),
    execute: async () => ({
      stdout: "\u001b[31m1 failing\u001b[0m\n  sign in rejects a bad password",
      code: 1,
    }),
  }),
  apply_patch: tool({
    description: "Applies a patch to a file.",
    inputSchema: object<{ path: string; patch: string }>({
      path: { type: "string" },
      patch: { type: "string" },
    }),
    execute: async ({ path }) => ({ applied: path }),
  }),
  get_weather: tool({
    description: "Gets the weather in a city.",
    inputSchema: object<{ city: string }>({ city: { type: "string" } }),
    execute: async ({ city }) => ({ city, temperature: 21, sky: "Sunny" }),
  }),
  lookup_user: tool({
    description: "Looks up a user by email.",
    inputSchema: object<{ email: string }>({ email: { type: "string" } }),
    execute: async ({ email }) => ({ email, name: "Ada Lovelace" }),
  }),
  log_event: tool({
    description: "Logs an event.",
    inputSchema: object<{ name: string }>({ name: { type: "string" } }),
    execute: async () => ({ logged: true }),
  }),
  pick_color: tool({
    description: "Asks the person to pick a color.",
    inputSchema: object<{ prompt: string }>({ prompt: { type: "string" } }),
    outputSchema: jsonSchema<{ color: string }>({
      type: "object",
      properties: { color: { type: "string" } },
    }),
  }),
  fetch_url: tool({
    description: "Fetches a URL.",
    inputSchema: jsonSchema<{ url: string }>({ type: "object", properties: { url: { type: "string" } } }),
    execute: async (): Promise<{ body: string }> => {
      throw new Error("Connection refused");
    },
  }),
};

export type FixtureMessage = UIMessage<
  unknown,
  {
    forecast: { city: string; temperature: number };
    "follow-ups": (string | { label: string; prompt: string })[];
  } & SurfaceDataTypes,
  InferUITools<typeof tools>
>;

type Prompt = { role: string; content: unknown }[];

function scriptOf(prompt: Prompt): ScriptName {
  const user = [...prompt].reverse().find((message) => message.role === "user");
  const content = user?.content;
  const text = Array.isArray(content)
    ? content.map((part: { type: string; text?: string }) => (part.type === "text" ? part.text : "")).join("")
    : String(content ?? "");
  return text.trim() as ScriptName;
}

/** The server's approval policy. `search_docs` asks, and a person may always allow it. */
export const policy: ToolApprovalConfiguration<typeof tools, Record<string, unknown>> = {
  delete_branch: { type: "user-approval", reason: "Deletes a branch on the remote" },
  search_docs: "user-approval",
  run_tests: "approved",
  drop_table: { type: "denied", reason: "Tables are never dropped" },
  run_command: "user-approval",
};

export const alwaysAllowable = ["search_docs"] as const;

export interface MockAgent {
  /** Answers like a route would: the policy, wrapped with the Always allow rules in the request body. */
  transport: ChatTransport<FixtureMessage>;
  model: MockLanguageModelV4;
  failNext(message?: string): void;
  /** Streams more text into the open "endless" answer. */
  push(text: string): void;
  /** Finishes the open "endless" answer. */
  end(): void;
  /** Steers the running turn, as a route's steering object does. Rejects while no turn runs. */
  steer(text: string, options: { id: string }): Promise<void>;
}

/** `body` is what an HTTP transport's `body` would send, like the rules from `createApprovalRules`. */
export function createMockAgent({ body }: { body?: () => { approvalRules?: unknown } } = {}): MockAgent {
  let failure: string | undefined;
  let held: ReadableStreamDefaultController<LanguageModelV4StreamPart> | undefined;
  // Whether the held stream thinks ("thinking", after its tool) rather than answers ("endless").
  let thinking = false;
  const model = new MockLanguageModelV4({
    doStream: async ({ prompt, abortSignal }) => {
      const script = scriptOf(prompt as Prompt);
      if (script === "waiting")
        return {
          stream: new ReadableStream<LanguageModelV4StreamPart>({
            start(controller) {
              abortSignal?.addEventListener("abort", () => controller.error(abortSignal.reason), {
                once: true,
              });
            },
          }),
        };
      if (failure !== undefined || script === "fail") {
        const message = failure ?? "Rate limited";
        failure = undefined;
        throw new Error(message);
      }
      const afterTool = (prompt as Prompt).at(-1)?.role === "tool";
      if (script === "thinking" && !afterTool) {
        return {
          stream: convertArrayToReadableStream([
            { type: "stream-start", warnings: [] },
            ...call("get_weather", { city: "Lisbon" })(),
            finish("tool-calls"),
          ]),
        };
      }
      if (script === "endless" || script === "thinking") {
        thinking = script === "thinking";
        const parts: LanguageModelV4StreamPart[] = thinking
          ? [
              { type: "stream-start", warnings: [] },
              { type: "reasoning-start", id: "r1" },
              { type: "reasoning-delta", id: "r1", delta: "Comparing the forecast " },
            ]
          : [
              { type: "stream-start", warnings: [] },
              { type: "text-start", id: "t1" },
              { type: "text-delta", id: "t1", delta: "Thinking about " },
            ];
        const stream = new ReadableStream<LanguageModelV4StreamPart>({
          start(controller) {
            held = controller;
            for (const part of parts) controller.enqueue(part);
            abortSignal?.addEventListener("abort", () => controller.error(abortSignal.reason));
          },
        });
        return { stream };
      }
      if (afterTool && script === "tool-fail") throw new Error("Network error");
      const scripted = scripts[script];
      const parts = afterTool
        ? textChunks(reply)
        : typeof scripted === "function"
          ? scripted()
          : (scripted ?? textChunks(`Unknown script ${script}. `));
      const reason = parts.some((part) => part.type === "tool-call") ? "tool-calls" : "stop";
      return {
        stream: convertArrayToReadableStream([
          { type: "stream-start", warnings: [] },
          ...parts,
          finish(reason),
        ]),
      };
    },
  });
  // The running turn's steering, as a route keeps it by chat id.
  let steering: Experimental_Steering | undefined;
  const route: ChatTransport<FixtureMessage>["sendMessages"] = async (options) => {
    const { approvalRules } = { ...body?.(), ...(options.body as { approvalRules?: unknown }) };
    const agent = new ToolLoopAgent({
      model,
      tools,
      maxRetries: 0,
      onError: () => {},
      toolApproval: toolApprovalWithRules(approvalRules, policy, { alwaysAllowable, chatId: options.chatId }),
    });
    const run = experimental_createSteering();
    steering = run;
    return createAgentUIStream({
      agent,
      uiMessages: options.messages,
      abortSignal: options.abortSignal,
      experimental_steering: run,
      sendSources: true,
      onError: (error) => (error instanceof Error ? error.message : String(error)),
      onFinish: () => {
        if (steering === run) steering = undefined;
      },
    });
  };
  return {
    transport: { sendMessages: route, reconnectToStream: async () => null },
    model,
    failNext(message = "Network error") {
      failure = message;
    },
    push(delta) {
      held?.enqueue(
        thinking ? { type: "reasoning-delta", id: "r1", delta } : { type: "text-delta", id: "t1", delta },
      );
    },
    end() {
      if (thinking) {
        held?.enqueue({ type: "reasoning-end", id: "r1" });
        for (const part of textChunks("Sunny in Lisbon. ")) held?.enqueue(part);
      } else held?.enqueue({ type: "text-end", id: "t1" });
      held?.enqueue(finish("stop"));
      held?.close();
      held = undefined;
    },
    async steer(text, { id }) {
      if (!steering) throw new Error("No turn is running");
      void steering.steer(text, { id });
    },
  };
}

export class FixtureChat<UI extends UIMessage = FixtureMessage> extends AbstractChat<UI> {
  constructor(init: ChatInit<UI> & { snapshot?: "clone" | "identity"; onWrite?: () => void }) {
    const { snapshot = "clone", onWrite, messages = [], ...rest } = init;
    let status: ChatStatus = "ready";
    let error: Error | undefined;
    let list = [...messages];
    let queued: UI[] = [];
    const copy = <T>(thing: T): T => (snapshot === "clone" ? structuredClone(thing) : thing);
    const state: ChatState<UI> = {
      get status() {
        return status;
      },
      set status(next) {
        status = next;
        onWrite?.();
      },
      get error() {
        return error;
      },
      set error(next) {
        error = next;
        onWrite?.();
      },
      get messages() {
        return list;
      },
      set messages(next) {
        list = next;
        onWrite?.();
      },
      get experimental_queuedMessages() {
        return queued;
      },
      set experimental_queuedMessages(next) {
        queued = next;
        onWrite?.();
      },
      pushMessage(message) {
        state.messages = [...list, copy(message)];
      },
      popMessage() {
        state.messages = list.slice(0, -1);
      },
      replaceMessage(index, message) {
        state.messages = list.map((current, at) => (at === index ? copy(message) : current));
      },
      snapshot: copy,
    };
    super({ ...rest, state });
  }
}
