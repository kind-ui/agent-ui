import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import {
  createApprovalRules,
  createTurnSettings,
  diffTool,
  type ToolRenderers,
  terminalTool,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import { type ChatStopRequest, createChatConnection } from "@kind-ui/agent-ui/adapters/ai-sdk/connection";
import type { SurfaceActionSend } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui";
import {
  type ChatTransport,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  type UIMessageChunk,
} from "ai";
import { math } from "../../../src/core/markdown/math.js";
import { createMockAgent, type FixtureMessage, SIGN_IN_PATCH } from "./ai-sdk.js";
import { expose } from "./expose.js";
import changes from "./harness-streams/changes.json?raw";
import claudeCode from "./harness-streams/claude-code.json?raw";
import codex from "./harness-streams/codex.json?raw";
import opencode from "./harness-streams/opencode.json?raw";
import { heavyThread } from "./heavy-thread.js";
import { levels, models } from "./model-control.js";

type Settings = { model: string; effort: string; mode: string };

import { answerChunks, finishChunks, scriptedServer } from "./stream-server.js";

// Recorded `HarnessAgent` runs, in each harness's tool shapes, replayed when the person sends anything.
const HARNESS_STREAMS: Record<string, string> = {
  "harness-claude-code": claudeCode,
  "harness-opencode": opencode,
  "harness-codex": codex,
  // One turn that edits, writes and patches files, for the row of changes under it. `-host` passes the host's own
  // files, `-off` turns the row off, and `-held` holds the turn's end until `kindAiChat.release()`.
  "harness-changes": changes,
  "harness-changes-host": changes,
  "harness-changes-off": changes,
  "harness-changes-held": changes,
};

const replay = (recorded: string, held?: Promise<void>): ChatTransport<FixtureMessage> => ({
  sendMessages: async () =>
    new ReadableStream<UIMessageChunk>({
      async start(controller) {
        const chunks = JSON.parse(recorded) as UIMessageChunk[];
        const end = held ? chunks.length - 2 : chunks.length;
        for (const chunk of chunks.slice(0, end)) controller.enqueue(chunk);
        await held;
        for (const chunk of chunks.slice(end)) controller.enqueue(chunk);
        controller.close();
      },
    }),
  reconnectToStream: async () => null,
});

const lines = [
  "How do I keep a chat scrolled to the newest reply?",
  "Follow the end while the reader is at the bottom, and let go the moment they scroll up.",
];

const text = (id: string, role: "user" | "assistant", body: string): FixtureMessage => ({
  id,
  role,
  parts: [{ type: "text", text: body, state: "done" }],
});

/**
 * The messages a variant starts with: `history-<n>` seeds n, `actions-<visibility>` and `read-aloud` 4, `branches-<variant>` what `<variant>` does, `file` a sent file and its answer, `steered` an answer
 * the person steered while it ran.
 */
/**
 * `count` messages, two lines taking turns. From 1,000 on, the person's message at index 100 is the one that says
 * "flaky", for find: 900 rows up from the end.
 */
export const history = (count: number, prefix = "h"): FixtureMessage[] =>
  Array.from({ length: count }, (_, index) =>
    count >= 1000 && index === 100
      ? text(`${prefix}${index}`, "user", "Which test is flaky on the login page?")
      : text(`${prefix}${index}`, index % 2 === 0 ? "user" : "assistant", lines[index % 2] as string),
  );

export function seed(variant: string): FixtureMessage[] {
  if (variant === "grouped-heavy-thread") return heavyThread();
  if (variant.endsWith("-flat")) return seed(variant.slice(0, -"-flat".length));
  if (variant.startsWith("branches-")) return seed(variant.slice("branches-".length));
  if (variant === "visited") return history(10);
  // A long chat, then the folded run `grouped` seeds.
  if (variant === "timeline") return [...history(40), ...seed("grouped")];
  // Math in an answer's reasoning and its text, for `extensions`, and code, for `markdownComponents`.
  if (variant === "math")
    return [
      text("q", "user", "What is the area under x squared from 0 to 1?"),
      {
        id: "a",
        role: "assistant",
        parts: [
          { type: "reasoning", text: "Integrate: $\\int_0^1 x^2\\,dx$, or `integrate(x^2)`.", state: "done" },
          { type: "text", text: "It's $\\frac{1}{3}$, from `integrate(x^2)`.", state: "done" },
        ],
      },
    ];
  // Text in two parts, after reasoning that says the same words, for search.
  if (variant === "search-parts")
    return [
      text("q", "user", "How far is the rollout?"),
      {
        id: "a",
        role: "assistant",
        parts: [
          { type: "reasoning", text: "Check the rollout.\n\nThe rollout is at 40%.", state: "done" },
          { type: "text", text: "First rollout.\n\nMiddle.", state: "done" },
          { type: "text", text: "Second rollout.\n\n- Last rollout.", state: "done" },
        ],
      },
    ];
  if (variant.startsWith("actions-") || variant === "read-aloud") return seed("history-4");
  if (variant === "resizable-terminal") {
    const lines = Array.from({ length: 80 }, (_, index) => `[build] step ${index + 1} done`).join("\n");
    return [
      text("r0", "user", "Show me the end of the build log."),
      {
        id: "r1",
        role: "assistant",
        parts: [
          {
            type: "tool-tail_log",
            toolCallId: "log",
            state: "output-available",
            input: { file: "build.log" },
            output: { lines },
          } as never,
        ],
      },
      ...history(300),
    ];
  }
  const count = /^history-(\d+)$/.exec(variant)?.[1];
  if (count) return history(Number(count));
  // Every 25th answer did a piece of work first, folded into its summary line. Tools are costly to mount, so a page
  // of them all would take most of a test's time to load.
  const grouped = /^grouped-history-(\d+)$/.exec(variant)?.[1];
  if (grouped) {
    return Array.from({ length: Number(grouped) }, (_, index): FixtureMessage => {
      if (index % 50 !== 1)
        return text(`h${index}`, index % 2 === 0 ? "user" : "assistant", lines[index % 2] as string);
      return {
        id: `h${index}`,
        role: "assistant",
        metadata: { createdAt: 0, finishedAt: 4_000 },
        parts: [
          { type: "step-start" },
          {
            type: "tool-get_weather",
            toolCallId: `w${index}`,
            state: "output-available",
            input: { city: "Lisbon" },
            output: { city: "Lisbon", temperature: 21, sky: "Sunny" },
          },
          { type: "step-start" },
          { type: "text", text: lines[1] as string, state: "done" },
        ],
      } as FixtureMessage;
    });
  }
  if (variant === "composer") {
    return [
      text("c0", "user", "Run the tests"),
      // Written by `messageMetadata` on `finish-step`: the last request's tokens.
      {
        ...text("c1", "assistant", "All 12 tests pass."),
        metadata: { usage: { inputTokens: 57_200, outputTokens: 400 } },
      },
    ];
  }
  if (variant === "usage") {
    const run = (input: number, output: number, cost: number, detail = {}) => ({
      usage: { inputTokens: input, outputTokens: output, ...detail },
      cost,
    });
    // As `usageMetadata` writes it: the last step's `usage`, and each request's total and cost under `runs`. The
    // second answer was continued after an approval, so it has two runs.
    return [
      text("u0", "user", "Fix the login redirect"),
      {
        ...text("u1", "assistant", "Fixed the redirect."),
        metadata: {
          usage: { inputTokens: 18_000, outputTokens: 600 },
          runs: {
            r1: run(30_000, 1_200, 0.0412, {
              inputTokenDetails: { cacheReadTokens: 20_000 },
              outputTokenDetails: { reasoningTokens: 300 },
            }),
          },
        },
      },
      text("u2", "user", "Run the tests"),
      {
        ...text("u3", "assistant", "All 12 tests pass."),
        metadata: {
          usage: { inputTokens: 51_200, outputTokens: 400 },
          runs: { r2: run(90_000, 900, 0.081), r3: run(12_000, 100, 0.01) },
        },
      },
    ];
  }
  if (variant === "grouped") {
    const done = <Name extends string>(name: Name, id: string, input: object, output: object) =>
      ({ type: `tool-${name}`, toolCallId: id, state: "output-available", input, output }) as never;
    return [
      text("u0", "user", "Run the tests and fix sign in."),
      {
        id: "a0",
        role: "assistant",
        // Written by `messageMetadata` on `start` and `finish`: four minutes of work.
        metadata: { createdAt: 1_765_000_000_000, finishedAt: 1_765_000_240_000 },
        parts: [
          { type: "step-start" },
          { type: "text", text: "Running the tests first.", state: "done" },
          done("run_command", "c1", { command: "npm test" }, { stdout: "1 failing", code: 1 }),
          { type: "step-start" },
          done(
            "apply_patch",
            "c2",
            { path: "src/sign-in.ts", patch: SIGN_IN_PATCH },
            { applied: "src/sign-in.ts" },
          ),
          { type: "step-start" },
          done("run_command", "c3", { command: "npm test" }, { stdout: "All passing", code: 0 }),
          { type: "step-start" },
          {
            type: "text",
            text: "Fixed sign in: the redirect lost its `next` path. The tests pass.",
            state: "done",
          },
        ],
      },
    ];
  }
  // Every default on: a turn that read, edited and checked the weather across an approval's continuation, whose
  // `createdAt` the route wrote again, then answered.
  if (variant === "defaults") {
    const done = <Name extends string>(name: Name, id: string, input: object, output: object) =>
      ({ type: `tool-${name}`, toolCallId: id, state: "output-available", input, output }) as never;
    return [
      text("u0", "user", "Fix sign in and check the weather."),
      {
        id: "a0",
        role: "assistant",
        metadata: { createdAt: 1_765_000_000_000, finishedAt: 1_765_000_020_000 },
        parts: [
          { type: "step-start" },
          { type: "reasoning", text: "The redirect drops `next`.", state: "done" },
          done("run_command", "c1", { command: "npm test" }, { stdout: "1 failing", code: 1 }),
          { type: "step-start" },
          done(
            "apply_patch",
            "c2",
            { path: "src/sign-in.ts", patch: SIGN_IN_PATCH },
            { applied: "src/sign-in.ts" },
          ),
          { type: "step-start" },
          done("get_weather", "c3", { city: "Lisbon" }, { city: "Lisbon", temperature: 21, sky: "Sunny" }),
          { type: "step-start" },
          { type: "text", text: "Fixed sign in. It's sunny in Lisbon.", state: "done" },
        ],
      },
    ];
  }
  if (variant === "tools") {
    const done = <Name extends string>(name: Name, id: string, input: object, output: object) =>
      ({ type: `tool-${name}`, toolCallId: id, state: "output-available", input, output }) as never;
    return [
      text("u0", "user", "Run the tests and fix sign in."),
      {
        id: "a0",
        role: "assistant",
        parts: [
          done("run_command", "c1", { command: "npm test" }, { stdout: "1 failing", code: 1 }),
          done(
            "apply_patch",
            "c2",
            { path: "src/sign-in.ts", patch: SIGN_IN_PATCH },
            { applied: "src/sign-in.ts" },
          ),
          done("get_weather", "c3", { city: "Lisbon" }, { city: "Lisbon", temperature: 21, sky: "Sunny" }),
          done(
            "lookup_user",
            "c4",
            { email: "ada@example.com" },
            { email: "ada@example.com", name: "Ada Lovelace" },
          ),
          done("log_event", "c5", { name: "asked" }, { logged: true }),
          {
            type: "tool-search_docs",
            toolCallId: "c6",
            state: "output-error",
            input: { query: "sign in" },
            errorText: "Search timed out",
          } as never,
          { type: "data-forecast", id: "d1", data: { city: "Lisbon", temperature: 19 } },
          { type: "text", text: "Fixed sign in.", state: "done" },
        ],
      },
    ];
  }
  if (variant === "steered") {
    return [
      text("s0", "user", "What's the weather in Paris?"),
      {
        id: "s1",
        role: "assistant",
        parts: [
          { type: "step-start" },
          { type: "text", text: "Checking Paris, France.", state: "done" },
          {
            type: "steering-message",
            id: "st1",
            parts: [{ type: "text", text: "Use Paris, Texas instead." }],
          },
          { type: "step-start" },
          { type: "text", text: "Paris, Texas is sunny.", state: "done" },
        ],
      },
    ];
  }
  if (variant === "follow-ups") {
    return [
      text("q0", "user", "Why does sign in fail?"),
      {
        id: "q1",
        role: "assistant",
        parts: [
          { type: "text", text: "The session cookie expires too soon.", state: "done" },
          {
            type: "data-follow-ups",
            data: ["How do I fix it?", { label: "Show a short answer", prompt: "text" }],
          },
        ],
      },
    ];
  }
  if (variant === "file") {
    return [
      {
        id: "f0",
        role: "user",
        parts: [
          {
            type: "file",
            mediaType: "text/plain",
            filename: "notes.txt",
            url: "data:text/plain;base64,aGVsbG8=",
          },
          { type: "text", text: "Summarize the notes." },
        ],
      },
      text("f1", "assistant", "The notes say hello."),
    ];
  }
  return [];
}

// The calls each layer's `tools` variant asked to run again, by id.
const retried: string[] = [];

export const fixtureTools = <Node>() =>
  ({
    search_docs: { always: true, retry: ({ call }) => void retried.push(call.toolCallId) },
    run_command: terminalTool({
      risk: "danger",
      riskText: "Runs on your machine",
      command: (input) => input.command,
      output: (output) => output.stdout,
      exitCode: (output) => output.code,
      summary: {
        live: "Running",
        done: "Ran",
        one: "command",
        many: "commands",
        target: (input) => input.command,
      },
    }),
    // The `resizable-terminal` variant's long log, whose height a person picks and keeps as its row scrolls away.
    tail_log: terminalTool({
      resizable: true,
      command: (input) => `tail -n 80 ${input.file}`,
      output: (output) => output.lines,
    }),
    apply_patch: diffTool({
      path: (input) => input.path,
      patch: (input) => input.patch,
      summary: { live: "Editing", done: "Edited", one: "file", many: "files", target: (input) => input.path },
    }),
    get_weather: {
      heading: ({ input }) => `Weather in ${input.city ?? ""}`,
      summary: { live: "Checking", done: "Checked", one: "forecast", many: "forecasts" },
    },
    log_event: { hidden: true },
  }) satisfies ToolRenderers<FixtureMessage, Node>;

/**
 * A durable run for the `resume` variant: `WorkflowChatTransport` over a scripted server, through a chat connection
 * whose stop endpoint records what it's sent. `kindResume` writes the newest response: `start` an answer, `drop` it
 * without `finish`, `answer` a held reconnect, `finish` the answer, or `fail` the network.
 */
function durableRun() {
  const server = scriptedServer({ holdResumes: true });
  const stops: { chatId: string; text: string | undefined }[] = [];
  const connection = createChatConnection<FixtureMessage>({
    fetch: server.fetch,
    stop: (request: ChatStopRequest<FixtureMessage>) => {
      const part = request.message?.parts.find((each) => each.type === "text");
      stops.push({ chatId: request.chatId, text: part?.type === "text" ? part.text : undefined });
    },
  });
  const transport = new WorkflowChatTransport<FixtureMessage>({
    api: "/api/chat",
    fetch: connection.fetch,
    maxConsecutiveErrors: 2,
  });
  const latest = () => server.streams.at(-1);
  const resume = {
    start: (text: string) => latest()?.push(...answerChunks("answer-1", text)),
    drop: () => latest()?.end(),
    answer: () => latest()?.answer(),
    finish: (text: string) => {
      latest()?.push({ type: "text-delta", id: "t1", delta: text }, ...finishChunks());
      latest()?.end();
    },
    fail: () => latest()?.fail(),
    requests: () => server.requests.map(({ method, url }) => `${method} ${url}`),
    stops: () => stops,
  };
  expose({ kindResume: resume });
  return { connection, transport, resume };
}

// A request in the `expiry` variant can be answered for a minute from when it's first seen.
const deadlines = new Map<string, string>();

/**
 * The chat options every layer's `ai-sdk-chat` case passes its binding, and `harness` for a `harness-*` variant, whose case
 * shows `harnessTools()` and whose transport replays a recorded run: the scripted agent (send a script's name, like
 * "reasoning", to play it), the variant's messages and, for `queue` and `queue-only`, `experimental_queue`. `view` is
 * what the case passes `ChatConversation` beside `fixtureTools`: the Always allow rules the agent's requests carry.
 * `send` is what it passes `ChatComposer`: `queue`, and the agent's `steer` for `queue`. `kindAiChat` fails the next
 * turn, streams into an "endless" answer, ends it, or steers.
 */
export function fixtureChat(variant: string) {
  const approvals = createApprovalRules(
    variant === "expiry"
      ? {
          expiresAt: (call) => {
            const id = call.approval?.approvalId ?? call.toolCallId;
            if (!deadlines.has(id)) deadlines.set(id, new Date(Date.now() + 60_000).toISOString());
            return deadlines.get(id);
          },
        }
      : {},
  );
  const agent = createMockAgent({ body: () => ({ approvalRules: approvals.rules() }) });
  // `composer`: the person's model, effort and approval mode, which the case's own controls change and each request
  // carries, as a transport's `prepareSendMessagesRequest` would send them.
  const composer = variant === "composer";
  const settings = createTurnSettings<Settings>({ model: "opus", effort: "medium", mode: "ask" });
  const sentSettings: Settings[] = [];
  const controls = {
    models,
    levels,
    initial: settings.get(),
    change: (key: keyof Settings) => (value: string) => settings.set({ ...settings.get(), [key]: value }),
  };
  const durable = variant === "resume" ? durableRun() : undefined;
  // `resume`, the durable run's `kindResume`, for a host that exposes the handle again (React's StrictMode).
  // What the `defaults` variant's thumbs reported, as `[messageId, rating]`.
  const feedback: [string, string | null][] = [];
  let release = () => {};
  const held =
    variant === "harness-changes-held" ? new Promise<void>((resolve) => (release = resolve)) : undefined;
  // `genui`: what the model read of each request, and the chat's `sendMessage`, which the case sets.
  const heard: string[] = [];
  const handle = {
    heard,
    send: undefined as ((message: SurfaceActionSend) => unknown) | undefined,
    feedback,
    retried,
    release: () => release(),
    failNext: agent.failNext,
    push: agent.push,
    end: agent.end,
    sentSettings,
    ...(durable && { resume: durable.resume }),
  };
  expose({ kindAiChat: handle });
  // `defaults` and `starters` keep every default; the others turn grouping and branches off, as before they were on,
  // unless `grouped*` (one tool is enough to fold) or `branches*`.
  const defaults = variant === "defaults" || variant === "starters";
  const view = {
    approvals,
    ...(durable && { connection: durable.connection }),
    ...(!defaults && { group: variant.startsWith("grouped") ? { minItems: 1 } : (false as const) }),
    ...(!defaults && !variant.startsWith("branches") && { branches: false }),
    // `-flat` renders every message, as `virtualize={false}` does; `nosearch` leaves `mod+f` to the browser.
    ...(variant.endsWith("-flat") && { virtualize: false }),
    ...(variant === "nosearch" && { search: false }),
    // `visited`: the reader last saw `h6`, and the chat's whole history is loaded.
    ...(variant === "visited" && { lastSeenId: "h6", beginning: true }),
    // `timeline`: a minimap, a checkpoint above each of the person's messages, and folded work titled by its time.
    ...(variant === "timeline" && {
      minimap: true,
      rewind: true,
      branches: true,
      group: { minItems: 1, titleStyle: "time" as const },
    }),
    ...(variant.startsWith("branches") && { branches: true }),
    ...(variant === "harness-changes-off" && { changes: false as const }),
    ...(variant === "follow-ups" && { followUps: "follow-ups" }),
    ...(variant === "follow-ups-always" && { followUps: () => ["Tell me more"] }),
    ...(variant === "read-aloud" && { readAloud: true }),
    ...(variant.startsWith("actions-") && {
      actionsVisibility: variant.slice("actions-".length) as "always" | "hover",
    }),
    ...(variant === "harness-changes-host" && {
      changes: {
        files: () => [
          { path: "docs/host.md", before: "Old\n", after: "New\n" },
          { path: "docs/notes.md", before: "A\n", after: "B\n" },
        ],
        onKeep: async () => {},
        onUndo: async () => {},
      },
    }),
    ...(variant === "usage" && { usage: true }),
    ...(variant === "math" && { extensions: [math()] }),
    ...(defaults && {
      starters: FIXTURE_STARTERS,
      onFeedback: (messageId: string, rating: string | null) => void feedback.push([messageId, rating]),
    }),
  };
  const queued = variant === "queue" || variant === "queue-only";
  // `composer`: the history and usage seeded, a context window to fill, and the settings its controls change.
  const send = queued
    ? { queue: true, ...(variant === "queue" && { steer: agent.steer }) }
    : composer
      ? { contextSize: 128_000, settings }
      : variant === "usage"
        ? { contextSize: 128_000 }
        : {};
  const recorded = HARNESS_STREAMS[variant.replace(/^grouped-/, "")];
  // Loaded only for `genui`, so the other variants never load `@a2ui/agent`.
  let genui: Promise<ChatTransport<FixtureMessage>> | undefined;
  const genuiTransport: ChatTransport<FixtureMessage> = {
    sendMessages: async (options) => {
      genui ??= import("./genui-chat.js").then((module) => module.genuiTransport(heard));
      return (await genui).sendMessages(options);
    },
    reconnectToStream: async () => null,
  };
  return {
    transport:
      (variant === "genui" ? genuiTransport : undefined) ??
      durable?.transport ??
      (recorded
        ? replay(recorded, held)
        : composer
          ? {
              ...agent.transport,
              sendMessages: (options: Parameters<ChatTransport<FixtureMessage>["sendMessages"]>[0]) => {
                sentSettings.push(settings.forRequest(options.chatId, options.messages));
                return agent.transport.sendMessages(options);
              },
            }
          : agent.transport),
    ...(durable && { id: "chat-1" }),
    // A fixed id keeps its draft across a reload.
    ...(composer && { id: "composer-chat" }),
    harness: recorded !== undefined,
    messages: seed(variant),
    ...(queued && { experimental_queue: true }),
    handle,
    view,
    send,
    controls,
  };
}

/** The `starters` variant's prompts: a string, and one that sends other words than it shows. */
export const FIXTURE_STARTERS = [
  "Run the tests",
  {
    id: "explain",
    label: "Explain this project",
    description: "Read the files first",
    prompt: "Explain it.",
  },
];

export const AI_CHAT_VARIANTS = [
  "activity",
  "chat",
  "chat-flat",
  "genui",
  "composer",
  "usage",
  "math",
  "search-parts",
  "defaults",
  "starters",
  "file",
  "steered",
  "tools",
  "expiry",
  "queue",
  "queue-only",
  "history-10",
  "resizable-terminal",
  "history-500",
  "history-1000",
  "history-5000",
  "nosearch",
  "visited",
  "timeline",
  "actions-always",
  "actions-hover",
  "grouped",
  "grouped-heavy-thread",
  "grouped-history-10",
  "grouped-history-50",
  "grouped-history-50-flat",
  "grouped-history-500",
  "grouped-history-1000",
  "grouped-history-1000-flat",
  "grouped-harness-claude-code",
  "branches",
  "branches-file",
  "follow-ups",
  "follow-ups-always",
  "read-aloud",
  "branches-history-10",
  "branches-history-500",
  "branches-history-1000",
  "resume",
  ...Object.keys(HARNESS_STREAMS),
];

/**
 * Threads over an in-memory store for every layer's `ai-sdk-chat-threads` case: two stored threads, each answered by the
 * scripted agent, so sending "approval" asks to delete a branch and "endless" runs until `kindAiChat.end()`;
 * `kindThreads` holds loads until released, or fails them. `init`
 * is what the case's chat factory passes its layer's chat beside `id` and `messages`.
 */
/** `size` messages in each stored thread, for the long-chat pages; the two short threads without it. */
export function fixtureThreads(size?: number) {
  const agent = createMockAgent();
  const handle = { failNext: agent.failNext, push: agent.push, end: agent.end };
  expose({ kindAiChat: handle });
  const stored: Record<string, FixtureMessage[]> = size
    ? { "sign-in": history(size, "s"), launch: history(size, "l") }
    : {
        "sign-in": [
          text("s0", "user", "Why does sign in drop the next path?"),
          text("s1", "assistant", "The redirect drops it before the callback."),
        ],
        launch: [
          text("l0", "user", "Plan the launch."),
          text("l1", "assistant", "Three steps: docs, demo, post."),
        ],
      };
  const threads = [
    { id: "sign-in", title: "Fix sign in", updatedAt: "2026-12-05T10:00:00.000Z" },
    { id: "launch", title: "Plan the launch", updatedAt: "2026-12-04T10:00:00.000Z" },
  ];
  let next = 0;
  let held: (() => void)[] | undefined;
  let failing = false;
  const loads = {
    hold: () => {
      held = [];
    },
    release: () => {
      for (const resume of held ?? []) resume();
      held = undefined;
    },
    failLoads: (fail: boolean) => {
      failing = fail;
    },
  };
  expose({ kindThreads: loads });
  const store = {
    list: async () => threads,
    load: async (id: string) => {
      if (held) await new Promise<void>((resume) => held?.push(resume));
      if (failing) throw new Error("Couldn't load the chat");
      return structuredClone(stored[id] ?? []);
    },
    rename: async (id: string, title: string) => {
      const thread = threads.find((each) => each.id === id);
      if (thread) thread.title = title;
    },
  };
  return {
    store,
    newId: () => `new-${next++}`,
    now: () => Date.UTC(2026, 11, 5, 12),
    init: {
      transport: agent.transport,
      sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    },
    handle,
    loads,
  };
}
