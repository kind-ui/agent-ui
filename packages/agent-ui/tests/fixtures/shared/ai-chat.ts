import {
  createApprovalRules,
  diffTool,
  type ToolRenderers,
  terminalTool,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import type { ChatTransport, UIMessageChunk } from "ai";
import { createMockAgent, type FixtureMessage, SIGN_IN_PATCH } from "./ai-sdk.js";
import { expose } from "./expose.js";
import claudeCode from "./harness-streams/claude-code.json?raw";
import codex from "./harness-streams/codex.json?raw";
import opencode from "./harness-streams/opencode.json?raw";

// Recorded `HarnessAgent` runs, in each harness's tool shapes, replayed when the person sends anything.
const HARNESS_STREAMS: Record<string, string> = {
  "harness-claude-code": claudeCode,
  "harness-opencode": opencode,
  "harness-codex": codex,
};

const replay = (recorded: string): ChatTransport<FixtureMessage> => ({
  sendMessages: async () =>
    new ReadableStream<UIMessageChunk>({
      start(controller) {
        for (const chunk of JSON.parse(recorded) as UIMessageChunk[]) controller.enqueue(chunk);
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
 * The messages a variant starts with: `history-<n>` seeds n, `file` a sent file and its answer, `steered` an answer
 * the person steered while it ran.
 */
export function seed(variant: string): FixtureMessage[] {
  const count = /^history-(\d+)$/.exec(variant)?.[1];
  if (count) {
    return Array.from({ length: Number(count) }, (_, index) =>
      text(`h${index}`, index % 2 === 0 ? "user" : "assistant", lines[index % 2] as string),
    );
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

export const fixtureTools = <Node>() =>
  ({
    search_docs: { always: true },
    run_command: terminalTool({
      risk: "danger",
      riskText: "Runs on your machine",
      command: (input) => input.command,
      output: (output) => output.stdout,
      exitCode: (output) => output.code,
    }),
    apply_patch: diffTool({ path: (input) => input.path, patch: (input) => input.patch }),
    get_weather: { heading: ({ input }) => `Weather in ${input.city ?? ""}` },
    log_event: { hidden: true },
  }) satisfies ToolRenderers<FixtureMessage, Node>;

// A request in the `expiry` variant can be answered for a minute from when it's first seen.
const deadlines = new Map<string, string>();

/**
 * The chat options every layer's `ai-chat` case passes its binding, and `harness` for a `harness-*` variant, whose case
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
  const handle = { failNext: agent.failNext, push: agent.push, end: agent.end };
  expose({ kindAiChat: handle });
  const view = { approvals };
  const queued = variant === "queue" || variant === "queue-only";
  const send = queued ? { queue: true, ...(variant === "queue" && { steer: agent.steer }) } : {};
  const recorded = HARNESS_STREAMS[variant];
  return {
    transport: recorded ? replay(recorded) : agent.transport,
    harness: recorded !== undefined,
    messages: seed(variant),
    ...(queued && { experimental_queue: true }),
    handle,
    view,
    send,
  };
}

export const AI_CHAT_VARIANTS = [
  "chat",
  "file",
  "steered",
  "tools",
  "expiry",
  "queue",
  "queue-only",
  "history-10",
  "history-500",
  ...Object.keys(HARNESS_STREAMS),
];
