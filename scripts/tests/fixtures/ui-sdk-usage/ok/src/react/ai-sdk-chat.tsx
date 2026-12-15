import type { ChatLike } from "@kind-ui/agent-ui/adapters/ai-sdk";
import type { UIMessage } from "ai";
import { Widget } from "./widget.js";

export const ChatWidget = ({ chat }: { chat: ChatLike<UIMessage> }) => <Widget aria-label={chat.id} />;
