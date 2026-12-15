<script setup lang="ts">
import { useChat } from "@ai-sdk/vue";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import { h } from "vue";
import {
  ChatComposer,
  ChatConversation,
  defineToolRenderers,
  terminalTool,
} from "@/components/ui/vue/ai-sdk-chat";
import { CodeBlock } from "@/components/ui/vue/code-block";
import type { ChatMessage } from "./coding-tools";

const tools = defineToolRenderers<ChatMessage>()({
  read_file: {
    heading: ({ input, status }) => `${status === "complete" ? "Read" : "Reading"} \`${input.path ?? ""}\``,
    output: ({ input, output }) =>
      output && h(CodeBlock, { "aria-label": input.path, code: output.content, language: "ts" }),
  },
  run_command: terminalTool({
    command: (input) => input.command,
    output: (output) => output.stdout,
    exitCode: (output) => output.code,
  }),
});

const chat = useChat<ChatMessage>({
  sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
});
</script>

<template>
  <div class="flex h-96 flex-col gap-3">
    <ChatConversation
      :chat="chat"
      :tools="tools"
      aria-label="Chat"
      empty-title="Ask the agent to check the sign-in tests"
      class="min-h-0 flex-1"
    />
    <ChatComposer :chat="chat" aria-label="Message" placeholder="Check the sign-in tests" />
  </div>
</template>
