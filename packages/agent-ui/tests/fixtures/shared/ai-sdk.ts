import {
  AbstractChat,
  type ChatInit,
  type ChatState,
  type ChatStatus,
  DirectChatTransport,
  type InferUITools,
  jsonSchema,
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
  | "tool-error"
  | "sources"
  | "preliminary"
  | "provider"
  | "tool-fail"
  | "endless"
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

function call(
  toolName: string,
  input: unknown,
  toolCallId = `call-${toolName}`,
): LanguageModelV4StreamPart[] {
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

const scripts: Record<Exclude<ScriptName, "fail" | "endless">, LanguageModelV4StreamPart[]> = {
  text: [...textChunks("Here is a short answer in a few words. ")],
  reasoning: [
    { type: "reasoning-start", id: "r1" },
    { type: "reasoning-delta", id: "r1", delta: "Check the branches first. " },
    { type: "reasoning-end", id: "r1" },
    ...textChunks("Two branches are merged. "),
  ],
  tool: call("read_file", { path: "src/sign-in.ts" }),
  approval: call("delete_branch", { name: "feature/login" }),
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
  fetch_url: tool({
    description: "Fetches a URL.",
    inputSchema: jsonSchema<{ url: string }>({ type: "object", properties: { url: { type: "string" } } }),
    execute: async (): Promise<{ body: string }> => {
      throw new Error("Connection refused");
    },
  }),
};

export type FixtureMessage = UIMessage<unknown, UIDataTypes, InferUITools<typeof tools>>;

type Prompt = { role: string; content: unknown }[];

function scriptOf(prompt: Prompt): ScriptName {
  const user = [...prompt].reverse().find((message) => message.role === "user");
  const content = user?.content;
  const text = Array.isArray(content)
    ? content.map((part: { type: string; text?: string }) => (part.type === "text" ? part.text : "")).join("")
    : String(content ?? "");
  return text.trim() as ScriptName;
}

export interface MockAgent {
  transport: DirectChatTransport<never, typeof tools>;
  model: MockLanguageModelV4;
  failNext(message?: string): void;
  /** Streams more text into the open "endless" answer. */
  push(text: string): void;
}

export function createMockAgent(): MockAgent {
  let failure: string | undefined;
  let held: ReadableStreamDefaultController<LanguageModelV4StreamPart> | undefined;
  const model = new MockLanguageModelV4({
    doStream: async ({ prompt, abortSignal }) => {
      const script = scriptOf(prompt as Prompt);
      if (failure !== undefined || script === "fail") {
        const message = failure ?? "Rate limited";
        failure = undefined;
        throw new Error(message);
      }
      if (script === "endless") {
        const parts: LanguageModelV4StreamPart[] = [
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
      const afterTool = (prompt as Prompt).at(-1)?.role === "tool";
      if (afterTool && script === "tool-fail") throw new Error("Network error");
      const parts = afterTool
        ? textChunks(reply)
        : (scripts[script] ?? textChunks(`Unknown script ${script}. `));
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
  const agent = new ToolLoopAgent({
    model,
    tools,
    maxRetries: 0,
    onError: () => {},
    toolApproval: {
      delete_branch: { type: "user-approval", reason: "Deletes a branch on the remote" },
      run_tests: "approved",
      drop_table: { type: "denied", reason: "Tables are never dropped" },
    },
  });
  return {
    transport: new DirectChatTransport({
      agent,
      sendSources: true,
      onError: (error) => (error instanceof Error ? error.message : String(error)),
    }),
    model,
    failNext(message = "Network error") {
      failure = message;
    },
    push(delta) {
      held?.enqueue({ type: "text-delta", id: "t1", delta });
    },
  };
}

export class FixtureChat<UI extends UIMessage = FixtureMessage> extends AbstractChat<UI> {
  constructor(init: ChatInit<UI> & { snapshot?: "clone" | "identity"; onWrite?: () => void }) {
    const { snapshot = "clone", onWrite, messages = [], ...rest } = init;
    let status: ChatStatus = "ready";
    let error: Error | undefined;
    let list = [...messages];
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
