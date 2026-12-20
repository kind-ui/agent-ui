<script module lang="ts">
  export const variants = ["basic", "many-50", "many-1000"];
</script>

<script lang="ts">
  import { Chat } from "@ai-sdk/svelte";
  import {
    ChatComposer,
    ChatConversation,
    ChatThreads,
    useChatThreads,
  } from "../../../../src/svelte/ai-sdk-chat/index.js";
  import { fixtureThreads } from "../../shared/ai-sdk-chat.js";
  import type { FixtureMessage } from "../../shared/ai-sdk.js";

  let { variant }: { variant: string; params: URLSearchParams } = $props();

  // svelte-ignore state_referenced_locally
  const { store, newId, now, init } = fixtureThreads(Number(variant.replace("many-", "")) || undefined);
  const { transport } = init;
  const threads = useChatThreads<FixtureMessage, Chat<FixtureMessage>>({
    store,
    newId,
    now,
    chat: ({ id, messages }) =>
      new Chat<FixtureMessage>({
        id,
        messages,
        ...init,
        transport: {
          sendMessages: (options) =>
            transport.sendMessages({ ...options, messages: $state.snapshot(options.messages) as FixtureMessage[] }),
          reconnectToStream: (options) => transport.reconnectToStream(options),
        },
      }),
  });
</script>

<div class="m-4 flex h-[32rem] w-[56rem] gap-3">
  <ChatThreads {threads} label="Chats" now="2026-12-05" class="w-64" />
  <div class="flex min-w-0 flex-1 flex-col gap-3">
    {#key threads.value}
      <ChatConversation
        chat={threads.chat}
        status={threads.loading ? "loading" : threads.error ? "error" : "ready"}
        error={threads.error?.message}
        onRetry={() => threads.open(threads.value)}
        aria-label="Chat"
        emptyTitle="Ask anything"
        class="min-h-0 flex-1"
      />
    {/key}
    <ChatComposer
      chat={threads.chat}
      disabled={threads.loading || threads.error !== undefined}
      aria-label="Message" placeholder="Ask anything" />
  </div>
</div>
