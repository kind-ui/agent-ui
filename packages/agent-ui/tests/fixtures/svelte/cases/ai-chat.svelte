<script module lang="ts">
  import { AI_CHAT_VARIANTS } from "../../shared/ai-chat.js";

  export const variants = AI_CHAT_VARIANTS;
</script>

<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
  import { untrack } from "svelte";
  import { ChatComposer, ChatConversation } from "../../../../src/svelte/ai-chat/index.js";
  import { fixtureChat } from "../../shared/ai-chat.js";
  import type { FixtureMessage } from "../../shared/ai-sdk.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  const { handle: _, view, transport, ...init } = untrack(() => fixtureChat(variant));
  const chat = new Chat<FixtureMessage>({
    ...init,
    // The chat hands its transport the `$state` messages, which the in-process agent's `structuredClone` of an
    // approved tool's input refuses; over HTTP they're serialized anyway.
    transport: {
      sendMessages: (options) =>
        transport.sendMessages({ ...options, messages: $state.snapshot(options.messages) as FixtureMessage[] }),
      reconnectToStream: (options) => transport.reconnectToStream(options),
    },
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
</script>

<div class="m-4 flex h-[32rem] w-[36rem] flex-col gap-3">
  <ChatConversation
    {chat}
    tools={view.tools}
    approvals={view.approvals}
    aria-label="Chat"
    emptyTitle="Ask anything"
    class="min-h-0 flex-1"
  /><ChatComposer {chat} aria-label="Message" placeholder="Ask anything" />
</div>
