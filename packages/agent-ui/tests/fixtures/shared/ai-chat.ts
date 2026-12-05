import { createApprovalRules } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { createMockAgent, type FixtureMessage } from "./ai-sdk.js";
import { expose } from "./expose.js";

const lines = [
  "How do I keep a chat scrolled to the newest reply?",
  "Follow the end while the reader is at the bottom, and let go the moment they scroll up.",
];

const text = (id: string, role: "user" | "assistant", body: string): FixtureMessage => ({
  id,
  role,
  parts: [{ type: "text", text: body, state: "done" }],
});

/** The messages a variant starts with: `history-<n>` seeds n, `file` a sent file and its answer. */
export function seed(variant: string): FixtureMessage[] {
  const count = /^history-(\d+)$/.exec(variant)?.[1];
  if (count) {
    return Array.from({ length: Number(count) }, (_, index) =>
      text(`h${index}`, index % 2 === 0 ? "user" : "assistant", lines[index % 2] as string),
    );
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

// A request in the `expiry` variant can be answered for a minute from when it's first seen.
const deadlines = new Map<string, string>();

/**
 * The chat options every layer's `ai-chat` case passes its binding: the scripted agent (send a script's name, like
 * "reasoning", to play it) and the variant's messages. `view` is what the case passes `ChatConversation`: Always allow
 * on `search_docs`, with rules the agent's requests carry. `kindAiChat` fails the next turn or streams into an
 * "endless" answer.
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
  const handle = { failNext: agent.failNext, push: agent.push };
  expose({ kindAiChat: handle });
  const view = { tools: { search_docs: { always: true } }, approvals };
  return { transport: agent.transport, messages: seed(variant), handle, view };
}

export const AI_CHAT_VARIANTS = ["chat", "file", "expiry", "history-10", "history-500"];
