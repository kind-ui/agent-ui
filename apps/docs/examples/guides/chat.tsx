"use client";
import { useChat } from "@ai-sdk/react";
import { createTurnSettings } from "@kind-ui/agent-ui/adapters/ai-sdk";
import { DefaultChatTransport } from "ai";
import { ChatComposer, ChatConversation } from "@/components/ui/ai-sdk-chat";
import { ApprovalMode } from "@/components/ui/approval-mode";
import { ModelControl } from "@/components/ui/model-control";

const STARTERS = ["Explain how streaming works", "Write a haiku about tests"];
const MODELS = [
  { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5" },
  { id: "claude-opus-5.5", name: "Claude Opus 5.5" },
  { id: "gpt-6.2-sol", name: "GPT-6.2 Sol" },
];
const LEVELS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

// What the person picks in the composer's controls, sent with each request. A change made during a turn waits for the
// next message, and the composer says so.
const settings = createTurnSettings({ model: "claude-sonnet-5.5", effort: "medium", mode: "ask" });
const choose = (key: "model" | "effort" | "mode") => (value: string) =>
  settings.set({ ...settings.get(), [key]: value });
const transport = new DefaultChatTransport({
  prepareSendMessagesRequest: ({ id, messages, body }) => ({
    body: { ...body, id, messages, settings: settings.forRequest(id, messages) },
  }),
});

export default function Chat() {
  const chat = useChat({ transport });

  return (
    <div className="flex h-96 flex-col gap-3">
      <ChatConversation chat={chat} aria-label="Chat" starters={STARTERS} className="min-h-0 flex-1" />
      <ChatComposer
        chat={chat}
        aria-label="Message"
        placeholder="Ask anything"
        contextSize={128_000}
        settings={settings}
        controls={
          <>
            <ModelControl
              models={MODELS}
              levels={LEVELS}
              defaultModel="claude-sonnet-5.5"
              defaultEffort="medium"
              onModelChange={choose("model")}
              onEffortChange={choose("effort")}
            />
            <ApprovalMode defaultValue="ask" onValueChange={choose("mode")} />
          </>
        }
      />
    </div>
  );
}
