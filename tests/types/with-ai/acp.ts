import { type ChatLike, createChatView } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { createChatBranches } from "@kind-ui/agent-ui/adapters/ai-sdk/branches";
import type { AcpChatMessage, AcpDataTypes, createAcpChat } from "@kind-ui/agent-ui/experimental/acp/chat";
import type { UIMessage } from "ai";

declare const acp: ReturnType<typeof createAcpChat>;
const chat: ChatLike<AcpChatMessage> = acp;
createChatView({ branches: createChatBranches<AcpChatMessage>() }).read(chat);
const typedDataChat: ChatLike<UIMessage<unknown, AcpDataTypes>> = acp;
createChatView<UIMessage<unknown, AcpDataTypes>>().read(typedDataChat);
