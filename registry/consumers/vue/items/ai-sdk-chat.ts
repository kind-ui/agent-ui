import { h } from "vue";
import { ChatComposer, ChatConversation, type VueChat } from "../components/ui/vue/ai-sdk-chat.js";

// A chat that already holds one exchange and sends nothing while it renders.
const chat: VueChat = {
  id: "consumer",
  messages: [
    { id: "u1", role: "user", parts: [{ type: "text", text: "How do I retry a request?" }] },
    { id: "a1", role: "assistant", parts: [{ type: "text", text: "Retry with backoff.", state: "done" }] },
  ],
  status: "ready",
  error: undefined,
  sendMessage: async () => {},
  regenerate: async () => {},
  stop: async () => {},
  addToolApprovalResponse: () => {},
};

export default () => [
  h(ChatConversation, { chat, "aria-label": "Chat", class: "h-48" }),
  h(ChatComposer, { chat, "aria-label": "Message", placeholder: "Ask anything" }),
];
