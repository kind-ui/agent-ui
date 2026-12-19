// Answers the guides' `/api/chat` in the browser, so their previews run without a server or a model: an agent
// with a scripted model in place of a real one, streamed through `DirectChatTransport` as the route would stream it.
import { toolApprovalWithRules } from "@kind-ui/agent-ui/adapters/ai-sdk";
import {
  createAgentUIStreamResponse,
  createUIMessageStreamResponse,
  DirectChatTransport,
  type Experimental_Steering,
  experimental_createSteering,
  jsonSchema,
  simulateReadableStream,
  stepCountIs,
  ToolLoopAgent,
  type ToolSet,
  tool,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { tools as codingTools } from "./coding-tools";
import { harnessRun } from "./harness-run";

type DoStream = MockLanguageModelV4["doStream"];
type StreamPart = Awaited<ReturnType<DoStream>>["stream"] extends ReadableStream<infer T> ? T : never;
type Prompt = Parameters<DoStream>[0]["prompt"];

const words = (text: string) => text.match(/\S+\s*/g) ?? [];

const text = (id: string, content: string): StreamPart[] => [
  { type: "text-start", id },
  ...words(content).map((delta): StreamPart => ({ type: "text-delta", id, delta })),
  { type: "text-end", id },
];

const reasoning = (id: string, content: string): StreamPart[] => [
  { type: "reasoning-start", id },
  ...words(content).map((delta): StreamPart => ({ type: "reasoning-delta", id, delta })),
  { type: "reasoning-end", id },
];

const call = (toolCallId: string, toolName: string, input: object): StreamPart => ({
  type: "tool-call",
  toolCallId,
  toolName,
  input: JSON.stringify(input),
});

function model(reply: (prompt: Prompt) => StreamPart[], chunkDelayInMs = 40) {
  return new MockLanguageModelV4({
    doStream: async ({ prompt }) => {
      const parts = reply(prompt);
      const input = Math.ceil(JSON.stringify(prompt).length / 4);
      const output = Math.ceil(
        parts.reduce((length, part) => length + (part.type === "text-delta" ? part.delta.length : 0), 0) / 4,
      );
      const finish: StreamPart = {
        type: "finish",
        finishReason: {
          unified: parts.some((part) => part.type === "tool-call") ? "tool-calls" : "stop",
          raw: undefined,
        },
        // About four characters a token, as a real model would count them.
        usage: {
          inputTokens: { total: input, noCache: input, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: output, text: output, reasoning: 0 },
        },
      };
      return { stream: simulateReadableStream({ chunks: [...parts, finish], chunkDelayInMs }) };
    },
  });
}

const chat = {
  model: model(() =>
    text(
      "answer",
      "This answer comes from a scripted model in your browser. Your route streams a real model's answer, which renders as **Markdown** while it arrives:\n\n```ts\nconst result = streamText({ model, messages });\n```",
    ),
  ),
  tools: {},
};

const agent = {
  model: model((prompt) => {
    const last = prompt.at(-1);
    const result =
      last?.role === "tool" ? last.content.findLast((part) => part.type === "tool-result") : undefined;
    if (!result) {
      return [
        ...reasoning(
          "thinking",
          "The person wants merged branches cleaned up. List the branches first, then delete only the merged ones.",
        ),
        call("call_list", "list_branches", {}),
      ];
    }
    if (result.output.type === "execution-denied" && result.toolName === "list_branches")
      return text("answer", "Okay, I didn't look at the branches.");
    if (result.toolName === "list_branches")
      return [call("call_delete", "delete_branch", { branch: "fix-retry" })];
    return result.output.type === "execution-denied"
      ? text("answer", "Okay, I left `fix-retry` alone.")
      : text("answer", "Deleted `fix-retry`. `main` and `release-1.4` are untouched.");
  }),
  tools: {
    list_branches: tool({
      description: "List the git branches",
      inputSchema: jsonSchema<Record<string, never>>({ type: "object", properties: {} }),
      execute: async () => [
        { name: "main", merged: false },
        { name: "fix-retry", merged: true },
        { name: "release-1.4", merged: false },
      ],
    }),
    delete_branch: tool({
      description: "Delete a git branch",
      inputSchema: jsonSchema<{ branch: string }>({
        type: "object",
        properties: { branch: { type: "string" } },
        required: ["branch"],
      }),
      execute: async ({ branch }) => ({ deleted: branch }),
    }),
  } satisfies ToolSet,
};

// Reads the file, asks to run the tests, then says what failed.
const coding = {
  model: model((prompt) => {
    const last = prompt.at(-1);
    const result =
      last?.role === "tool" ? last.content.findLast((part) => part.type === "tool-result") : undefined;
    if (!result) return [call("call_read", "read_file", { path: "src/sign-in.ts" })];
    if (result.toolName === "read_file") return [call("call_test", "run_command", { command: "npm test" })];
    return result.output.type === "execution-denied"
      ? text("answer", "Okay, I didn't run the tests.")
      : text(
          "answer",
          "One test fails: `signIn` accepts an empty password. It should check the password itself.",
        );
  }),
  tools: codingTools,
};

// Answers each message, or the steer that came in while it ran, slowly enough to send more meanwhile.
const queue = {
  model: model((prompt) => {
    const last = prompt.findLast((message) => message.role === "user");
    const said = last?.content.map((part) => (part.type === "text" ? part.text : "")).join("") ?? "";
    return text(
      "answer",
      `On "${said}": this scripted answer takes a few seconds, so you can queue, edit or steer while it streams. Your route streams a real model's answer.`,
    );
  }, 120),
};

// The running turn's steering by chat id, as a route keeps it.
const runs = new Map<string, Experimental_Steering>();

// The route's policy: both tools ask a person, and a person may always allow listing branches.
const policy = {
  list_branches: "user-approval" as const,
  delete_branch: { type: "user-approval" as const, reason: "Deletes the branch on the remote" },
};

type Body = { id: string; messages: UIMessage[]; approvalRules?: unknown };

const routes = {
  // Each request's tokens go in the answer's metadata, which the composer's Context Meter reads.
  chat: () =>
    new DirectChatTransport({
      agent: new ToolLoopAgent(chat),
      messageMetadata: ({ part }) => (part.type === "finish-step" ? { usage: part.usage } : undefined),
    }),
  tools: () =>
    new DirectChatTransport({
      agent: new ToolLoopAgent({
        ...coding,
        toolApproval: { run_command: "user-approval" },
        stopWhen: stepCountIs(5),
      }),
    }),
  agent: ({ id, approvalRules }: Body) =>
    new DirectChatTransport({
      agent: new ToolLoopAgent({
        ...agent,
        toolApproval: toolApprovalWithRules(approvalRules, policy, {
          alwaysAllowable: ["list_branches"],
          chatId: id,
        }),
        stopWhen: stepCountIs(5),
      }),
    }),
};

async function respondQueue(request: Request) {
  const { id, messages }: Body = await request.json();
  const steering = experimental_createSteering();
  runs.set(id, steering);
  return createAgentUIStreamResponse({
    agent: new ToolLoopAgent(queue),
    uiMessages: messages,
    experimental_steering: steering,
    abortSignal: request.signal,
    onFinish: () => {
      if (runs.get(id) === steering) runs.delete(id);
    },
  });
}

async function steer(request: Request) {
  const { chatId, id, text }: { chatId: string; id: string; text: string } = await request.json();
  const steering = runs.get(chatId);
  if (!steering) return new Response(null, { status: 409 });
  void steering.steer(text, { id });
  return new Response(null, { status: 202 });
}

async function respond(request: Request, route: keyof typeof routes) {
  const body: Body = await request.json();
  const { id, messages } = body;
  const stream = await routes[route](body).sendMessages({
    trigger: "submit-message",
    chatId: id,
    messageId: undefined,
    messages: messages as never,
    abortSignal: request.signal,
  });
  return createUIMessageStreamResponse({ stream });
}

// Replays the recorded run, as a `HarnessAgent` route would stream it, a chunk every few milliseconds.
const respondHarness = () =>
  createUIMessageStreamResponse({
    stream: simulateReadableStream({ chunks: harnessRun, chunkDelayInMs: 40 }),
  });

// The threads guide's store: each chat's title, when it last changed and its messages, as a database row would hold.
const minutes = (count: number) => Date.now() - count * 60_000;
const saved = (role: "user" | "assistant", id: string, words: string): UIMessage => ({
  id,
  role,
  parts: [{ type: "text", text: words }],
});
const chats = new Map<string, { title: string; updatedAt: number; messages: UIMessage[] }>([
  [
    "release-notes",
    {
      title: "Write the release notes",
      updatedAt: minutes(12),
      messages: [
        saved("user", "r0", "Write the release notes for 1.4."),
        saved("assistant", "r1", "Here's a draft: threads keep running when you switch."),
      ],
    },
  ],
  [
    "flaky-test",
    {
      title: "Why is the sign in test flaky?",
      updatedAt: minutes(60 * 26),
      messages: [
        saved("user", "f0", "Why is the sign in test flaky?"),
        saved("assistant", "f1", "It waits on a timer instead of the redirect."),
      ],
    },
  ],
]);

// Lists, loads, renames and deletes chats, as your `/api/chats` routes would over your store.
function respondChats(url: URL, init: RequestInit | undefined) {
  const id = decodeURIComponent(url.pathname.slice("/api/chats/".length));
  const reply = (body: unknown, status = 200) => Response.json(body, { status });
  if (url.pathname === "/api/chats")
    return reply(
      [...chats]
        .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
        .map(([key, { title, updatedAt }]) => ({
          id: key,
          title,
          updatedAt: new Date(updatedAt).toISOString(),
        })),
    );
  const stored = chats.get(id);
  if (!stored) return reply(null, 404);
  if (init?.method === "DELETE") chats.delete(id);
  else if (init?.method === "PATCH")
    stored.title = (JSON.parse(String(init.body)) as { title: string }).title;
  else return reply(stored.messages);
  return reply(null);
}

// The agent's route, saving the whole chat when its turn ends, as the AI SDK's persistence recipe does.
async function respondThreads(request: Request) {
  const { id, messages }: Body = await request.json();
  const first = messages.find((message) => message.role === "user");
  const title = first?.parts.map((part) => (part.type === "text" ? part.text : "")).join("") || "New chat";
  return createAgentUIStreamResponse({
    agent: new ToolLoopAgent({
      ...agent,
      toolApproval: toolApprovalWithRules(undefined, policy, { alwaysAllowable: [], chatId: id }),
      stopWhen: stepCountIs(5),
    }),
    uiMessages: messages,
    originalMessages: messages as never,
    abortSignal: request.signal,
    onFinish: ({ messages: all }) => {
      chats.set(id, {
        title: chats.get(id)?.title ?? title,
        updatedAt: Date.now(),
        messages: all as UIMessage[],
      });
    },
  });
}

// The durable guide's workflow runs, by run id, and each chat's active run, as a Workflow route keeps them: every
// chunk the run has written, so a reconnect reads from any index, and whether a person stopped it.
const workflowRuns = new Map<string, { chunks: UIMessageChunk[]; stopped: boolean }>();
const activeRuns = new Map<string, string>();
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const durableAnswer = (messageId: string): UIMessageChunk[] => [
  { type: "start", messageId },
  { type: "start-step" },
  { type: "text-start", id: "answer" },
  ...words(
    "This answer runs as a durable workflow. Halfway through, the function that streamed it timed out, as a long run's does, and the transport reconnected to the run through `GET /api/chat/{runId}/stream`, picking up at the chunk it stopped at, in the same message. Press Stop during an answer and the stop route cancels the run, so nothing reconnects.",
  ).map((delta): UIMessageChunk => ({ type: "text-delta", id: "answer", delta })),
  { type: "text-end", id: "answer" },
  { type: "finish-step" },
  { type: "finish", finishReason: "stop" },
];

// Streams a run's chunks from `from` to `to`, one every 80 ms, until a person stops it.
function streamRun(runId: string, from: number, to?: number) {
  const run = workflowRuns.get(runId);
  let at = from;
  const stream = new ReadableStream<UIMessageChunk>({
    async pull(controller) {
      await pause(80);
      if (!run || run.stopped || at >= (to ?? run.chunks.length)) return controller.close();
      controller.enqueue(run.chunks[at++] as UIMessageChunk);
    },
  });
  return createUIMessageStreamResponse({ stream, headers: { "x-workflow-run-id": runId } });
}

// `POST /api/chat` starts a run and streams it until the function times out, halfway; the transport then reads the
// rest from `GET /api/chat/{runId}/stream`. `POST /api/chat/{chatId}/stop` cancels the chat's run.
async function respondDurable(url: URL, init: RequestInit | undefined) {
  const [, , , id, action] = url.pathname.split("/");
  if (action === "stop") {
    const run = workflowRuns.get(activeRuns.get(decodeURIComponent(id ?? "")) ?? "");
    if (run) run.stopped = true;
    return Response.json({ success: true });
  }
  if (action === "stream") {
    // A cold start, so the reconnect shows.
    await pause(1200);
    return streamRun(decodeURIComponent(id ?? ""), Number(url.searchParams.get("startIndex") ?? 0));
  }
  const { id: chatId }: Body = JSON.parse(String(init?.body));
  const runId = `run-${workflowRuns.size + 1}`;
  const chunks = durableAnswer(`${runId}-answer`);
  workflowRuns.set(runId, { chunks, stopped: false });
  activeRuns.set(chatId, runId);
  return streamRun(runId, 0, Math.floor(chunks.length / 2));
}

type Route = keyof typeof routes | "queue" | "harness" | "threads" | "durable";

// The routes of every guide example on the page, the one used last at the end, and the route each chat id sent from
// first, so a chat's later requests (a queued message, an approval's continuation) go to its own example.
const served: Route[] = [];
const owners = new Map<string, Route>();
let original: typeof fetch | undefined;

function ownerOf(init: RequestInit | undefined) {
  let id: unknown;
  try {
    id = (JSON.parse(String(init?.body)) as { id?: unknown }).id;
  } catch {}
  const last = served.at(-1);
  if (typeof id !== "string") return last;
  const owner = owners.get(id);
  if (owner && served.includes(owner)) return owner;
  if (last) owners.set(id, last);
  return last;
}

function answer(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  const request = () => new Request(url, init);
  const pass = () => (original as typeof fetch)(input, init);
  if (url.pathname.startsWith("/api/chats"))
    return served.includes("threads") ? Promise.resolve(respondChats(url, init)) : pass();
  if (url.pathname === "/api/chat/steer") return served.includes("queue") ? steer(request()) : pass();
  if (url.pathname.startsWith("/api/chat/"))
    return served.includes("durable") ? respondDurable(url, init) : pass();
  if (url.pathname !== "/api/chat") return pass();
  const route = ownerOf(init);
  if (!route) return pass();
  if (route === "durable") return respondDurable(url, init);
  if (route === "threads") return respondThreads(request());
  if (route === "harness") return Promise.resolve(respondHarness());
  return route === "queue" ? respondQueue(request()) : respond(request(), route);
}

/**
 * Answers a guide example's `/api/chat` with its scripted route until the returned function is called; `queue` also
 * answers `POST /api/chat/steer`, `threads` the `/api/chats` routes, `harness` replays a recorded coding agent run, and
 * `durable` runs a workflow whose function times out halfway through each answer. With several examples on a page,
 * a chat's first `POST /api/chat` goes to the one `preferRoute` named last.
 */
export function serveChat(route: Route) {
  if (!original) {
    original = window.fetch;
    window.fetch = answer;
  }
  served.push(route);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    served.splice(served.lastIndexOf(route), 1);
    if (served.length > 0 || !original) return;
    window.fetch = original;
    original = undefined;
  };
}

/** Sends the page's `POST /api/chat` to `route`, as a person starts using its example. */
export function preferRoute(route: Route) {
  const at = served.lastIndexOf(route);
  if (at === -1 || at === served.length - 1) return;
  served.splice(at, 1);
  served.push(route);
}
