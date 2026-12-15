"use client";
import { useChat } from "@ai-sdk/react";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import {
  ChatComposer,
  ChatConversation,
  defineToolRenderers,
  terminalTool,
} from "@/components/ui/ai-sdk-chat";
import { CodeBlock } from "@/components/ui/code-block";
import type { ChatMessage } from "./coding-tools";

const tools = defineToolRenderers<ChatMessage>()({
  read_file: {
    heading: ({ input, status }) => `${status === "complete" ? "Read" : "Reading"} \`${input.path ?? ""}\``,
    output: ({ input, output }) =>
      output && <CodeBlock aria-label={input.path} code={output.content} language="ts" />,
  },
  run_command: terminalTool({
    command: (input) => input.command,
    output: (output) => output.stdout,
    exitCode: (output) => output.code,
  }),
});

export default function Chat() {
  const chat = useChat<ChatMessage>({
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });

  return (
    <div className="flex h-96 flex-col gap-3">
      <ChatConversation
        chat={chat}
        tools={tools}
        aria-label="Chat"
        emptyTitle="Ask the agent to check the sign-in tests"
        className="min-h-0 flex-1"
      />
      <ChatComposer chat={chat} aria-label="Message" placeholder="Check the sign-in tests" />
    </div>
  );
}
