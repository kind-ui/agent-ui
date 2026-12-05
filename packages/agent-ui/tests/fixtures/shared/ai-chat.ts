import type { ChatTransport } from "ai";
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

/**
 * The chat options every layer's `ai-chat` case passes its binding: the scripted agent behind `DirectChatTransport`
 * (send a script's name, like "reasoning", to play it) and the variant's messages. `kindAiChat` fails the next turn
 * or streams into an "endless" answer.
 */
export function fixtureChat(variant: string) {
  const agent = createMockAgent();
  const handle = { failNext: agent.failNext, push: agent.push };
  expose({ kindAiChat: handle });
  // The agent's transport is typed for its own message type, whose data parts are `never`.
  const transport = agent.transport as unknown as ChatTransport<FixtureMessage>;
  return { transport, messages: seed(variant), handle };
}

export const AI_CHAT_VARIANTS = ["chat", "file", "history-10", "history-500"];
