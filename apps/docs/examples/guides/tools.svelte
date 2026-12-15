<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
  import {
    ChatComposer,
    ChatConversation,
    defineToolRenderers,
    type ToolRendererProps,
    terminalTool,
  } from "@/components/ui/svelte/ai-sdk-chat/index.js";
  import { CodeBlock } from "@/components/ui/svelte/code-block/index.js";
  import type { ChatMessage } from "./coding-tools";

  const tools = defineToolRenderers<ChatMessage>()({
    read_file: {
      heading: ({ input, status }) => `${status === "complete" ? "Read" : "Reading"} \`${input.path ?? ""}\``,
      output: file,
    },
    run_command: terminalTool({
      command: (input) => input.command,
      output: (output) => output.stdout,
      exitCode: (output) => output.code,
    }),
  });

  const chat = new Chat<ChatMessage>({
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
</script>

{#snippet file({ input, output }: ToolRendererProps<ChatMessage, "read_file">)}
  {#if output}<CodeBlock aria-label={input.path} code={output.content} language="ts" />{/if}
{/snippet}

<div class="flex h-96 flex-col gap-3">
  <ChatConversation
    {chat}
    {tools}
    aria-label="Chat"
    emptyTitle="Ask the agent to check the sign-in tests"
    class="min-h-0 flex-1"
  />
  <ChatComposer {chat} aria-label="Message" placeholder="Check the sign-in tests" />
</div>
