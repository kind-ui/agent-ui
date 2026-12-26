// Compile-time assignability of the pinned `ai` UI types to the adapter.
import type { Message, MessageStatus, Part } from "@kind-ui/agent-ui";
import {
  type ChatLike,
  type ChatViewMessage,
  createChatView,
  fromChatStatus,
  fromUIMessagePart,
  fromUIMessages,
  toApprovalResponse,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import { type AgentDataTypes, agentUIStream } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/agent";
import { acp } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/agent/acp";
import {
  type SurfaceDataTypes,
  surfaceAction,
  surfaceState,
} from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui";
import { genui } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui/server";
import { pricesFromGateway, usageMetadata } from "@kind-ui/agent-ui/adapters/ai-sdk/usage";
import type {
  AbstractChat,
  ChatAddToolApproveResponseFunction,
  ChatStatus,
  convertToModelMessages,
  createUIMessageStreamResponse,
  gateway,
  InferUITools,
  streamText,
  Tool,
  toUIMessageStream,
  UIDataTypes,
  UIMessage,
} from "ai";

type Tools = { search: { input: { query: string }; output: { temp: number } } };
type Data = { weather: { temp: number } };
type AppMessage = UIMessage<{ model: string }, Data, Tools>;

declare const messages: AppMessage[];
declare const untyped: UIMessage[];
declare const status: ChatStatus;
declare const untypedPart: UIMessage["parts"][number];
declare const appPart: AppMessage["parts"][number];
declare const addToolApprovalResponse: ChatAddToolApproveResponseFunction;

const mapped: Message[] = fromUIMessages(messages, status);
const plain: Message[] = fromUIMessages(untyped);
const part: Part | null = fromUIMessagePart(untypedPart, { messageId: "m", index: 0 });
const typedPart: Part | null = fromUIMessagePart(appPart, { messageId: "m", index: 0 });
const messageStatus: MessageStatus = fromChatStatus(status);

const approval = { approvalId: "appr-1", generation: 0, state: "requested" } as const;
void addToolApprovalResponse(toApprovalResponse(approval, { approved: true }));

declare const chatTools: {
  read_file: Tool<{ path: string }, { content: string }>;
  delete_branch: Tool<{ name: string }, { deleted: string }>;
};
type ChatMessage = UIMessage<unknown, UIDataTypes, InferUITools<typeof chatTools>>;
declare const sdkChat: AbstractChat<ChatMessage>;
const chat: ChatLike<ChatMessage> = sdkChat;

const view = createChatView<ChatMessage>({
  tools: {
    read_file: {
      heading: ({ input, status }) => `${status === "complete" ? "Read" : "Reading"} \`${input.path}\``,
    },
  },
});
// @ts-expect-error A tool the chat doesn't have.
createChatView<ChatMessage>({ tools: { read_files: { hidden: true } } });
// @ts-expect-error `read_file` takes a `path`, not a `name`.
createChatView<ChatMessage>({ tools: { read_file: { heading: ({ input }) => input.name ?? "" } } });

const viewMessages: ChatViewMessage<ChatMessage>[] = view.read(chat).messages;
const neutral: Message[] = viewMessages;
for (const viewPart of viewMessages.flatMap((message) => message.parts)) {
  if (viewPart.type !== "step" || viewPart.step.kind !== "tool") continue;
  const { call } = viewPart.step;
  if (call.name === "read_file") {
    const path: string | undefined =
      call.input.state === "ready" ? call.input.value.path : call.input.value?.path;
    const content: string | undefined = call.output?.value.content;
    // @ts-expect-error `read_file`'s output has no `deleted`.
    void call.output?.value.deleted;
    void [path, content];
  }
}
void view.actions(chat).retry("m1");
// Every AI SDK chat has `addToolOutput`, so `answer` reaches it.
const addToolOutput: NonNullable<ChatLike<ChatMessage>["addToolOutput"]> = sdkChat.addToolOutput;
void view.actions(chat).answer("call-1", { content: "" });
void addToolOutput;

// A route's metadata, priced from AI Gateway's model list.
declare const route: ReturnType<typeof streamText>;
declare const models: Awaited<ReturnType<typeof gateway.getAvailableModels>>["models"];
void route.toUIMessageStreamResponse({
  messageMetadata: usageMetadata({ prices: pricesFromGateway(models) }),
});

// Generative UI on a route: the transform's output is a UI message stream, and the converter fits
// `convertToModelMessages`, beside an app's own data parts.
type GenuiMessage = UIMessage<unknown, SurfaceDataTypes & Data>;
declare const genuiMessages: GenuiMessage[];
const ui = genui();
declare const respond: typeof createUIMessageStreamResponse;
declare const toModel: typeof convertToModelMessages<GenuiMessage>;
void respond({ stream: ui.transform(route.toUIMessageStream()) });
void toModel(genuiMessages, {
  convertDataPart: ui.convertDataPart(genuiMessages, (each) =>
    each.type === "data-weather" ? { type: "text" as const, text: JSON.stringify(each.data) } : undefined,
  ),
});
declare const genuiChat: AbstractChat<GenuiMessage>;
// A data renderer's Surface: an AI SDK chat is a `SurfaceChat`.
const surface = surfaceState(genuiChat, "m1:2");
void [surface.readOnly, surface.streaming, surface.onAction];
const sendMessage = genuiChat.sendMessage.bind(genuiChat);
void sendMessage(
  surfaceAction({ name: "buy", surfaceId: "s", sourceComponentId: "b", timestamp: "", context: {} }, "m1"),
);

// A coding agent's route: its full stream through the AI SDK's own conversion, with the extras' data parts, is a
// UI message stream, and the parts type a message's data.
declare const toUI: typeof toUIMessageStream;
void respond({
  stream: agentUIStream({ stream: route.fullStream, extras: [acp()], convert: (stream) => toUI({ stream }) }),
});
declare const agentMessage: UIMessage<unknown, AgentDataTypes>;
for (const each of agentMessage.parts) if (each.type === "data-plan") void each.data.items[0]?.status;

export { mapped, messageStatus, neutral, part, plain, typedPart };
