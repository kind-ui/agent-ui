// The generative UI chat: a route in the page, as the server subpath runs on an AI SDK route. Each request's
// messages are converted for the model with `convertDataPart`, which `heard` keeps, and the answer streams through
// `genui().transform`: "laptops" replays the recorded answer, "broken" writes a block the server rejects, and an
// action is answered in text.
import { genui } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui/server";
import { type ChatTransport, convertToModelMessages, type UIMessageChunk } from "ai";
import type { FixtureMessage } from "./ai-sdk.js";
import laptops from "./genui-streams/laptops.json?raw";

const ui = genui();

const textAnswer = (messageId: string, text: string): UIMessageChunk[] => [
  { type: "start", messageId },
  { type: "text-start", id: "t1" },
  ...(text.match(/.{1,6}/gs) ?? []).map((delta) => ({ type: "text-delta" as const, id: "t1", delta })),
  { type: "text-end", id: "t1" },
  { type: "finish", finishReason: "stop" },
];

/** What the model reads of the person's newest message, as text. */
const readOf = (message: { content: unknown } | undefined) =>
  typeof message?.content === "string"
    ? message.content
    : ((message?.content ?? []) as { type: string; text?: string }[])
        .map((part) => (part.type === "text" ? part.text : ""))
        .join("\n");

export function genuiTransport(heard: string[]): ChatTransport<FixtureMessage> {
  let turn = 0;
  return {
    sendMessages: async ({ messages }) => {
      turn += 1;
      const model = await convertToModelMessages(messages, { convertDataPart: ui.convertDataPart(messages) });
      const read = readOf(model.at(-1));
      heard.push(read);
      const messageId = `genui-answer-${turn}`;
      const chunks: UIMessageChunk[] = read.includes("A2UI action")
        ? textAnswer(messageId, "I'll watch those prices.")
        : read.trim() === "broken"
          ? textAnswer(
              messageId,
              'Let me try.\n<a2ui>\nsurface("broken")\nroot = Widget("x")\n</a2ui>\nSorry about that.',
            )
          : (JSON.parse(laptops) as UIMessageChunk[]).map((chunk) =>
              chunk.type === "start" ? { ...chunk, messageId } : chunk,
            );
      const stream = new ReadableStream<UIMessageChunk>({
        async start(controller) {
          for (const chunk of chunks) {
            controller.enqueue(chunk);
            await new Promise((resolve) => setTimeout(resolve, 1));
          }
          controller.close();
        },
      });
      return ui.transform(stream);
    },
    reconnectToStream: async () => null,
  };
}
