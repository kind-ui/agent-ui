<script lang="ts">
  import { type ConversationState, createConversationController } from "@kind-ui/agent-ui/core";
  import { flushSync } from "svelte";
  import {
    Conversation,
    ConversationContent,
    ConversationJump,
    ConversationRow,
    ConversationViewport,
  } from "../../../../../src/svelte/conversation/index.js";
  import { type ConversationRestore, restorePositions } from "../../../shared/conversation.js";
  import { expose } from "../../../shared/expose.js";

  // Two threads in one virtualized conversation, switched by `positionKey`, each keeping its place in
  // `restorePositions`.
  let { count }: { count: number } = $props();

  type Message = { id: string; role: "user" | "assistant"; text: string };
  const lines = [
    "How do I keep a chat scrolled to the newest reply?",
    "Follow the end while the reader is at the bottom, and let go the moment they scroll up. A jump control brings them back, with a count of what arrived while they were away.",
    "And long histories?",
    "Render only the rows in view and measure each one as it mounts, so the scrollbar stays steady.",
  ];
  const messages = (from: number, n: number, prefix: string): Message[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `${prefix}${from + i}`,
      role: (from + i) % 2 === 0 ? "user" : "assistant",
      text: lines[(from + i) % lines.length] as string,
    }));

  // svelte-ignore state_referenced_locally
  let threads = $state.raw({ a: messages(0, count, "a"), b: messages(0, count, "b") });
  let thread: "a" | "b" = $state("a");
  let late = $state(false);
  let shown = $state(true);
  const controller = createConversationController();
  let list = $derived(late ? [] : threads[thread]);

  const restore: ConversationRestore = {
    show: (next) => flushSync(() => (thread = next)),
    showLate: (next) => {
      flushSync(() => {
        late = true;
        thread = next;
      });
      flushSync(() => (late = false));
    },
    remount: () => {
      flushSync(() => (shown = false));
      flushSync(() => (shown = true));
    },
    position: () => controller.position(),
    restore: (position) => controller.restore(position),
  };
  expose({
    kindRestore: restore,
    kindConversation: {
      append: (n = 1) => (threads = { ...threads, a: [...threads.a, ...messages(threads.a.length, n, "a")] }),
      stream: (chunk: string) =>
        (threads = {
          ...threads,
          a: threads.a.map((m, i) => (i === threads.a.length - 1 ? { ...m, text: m.text + chunk } : m)),
        }),
    },
  });
</script>

{#if shown}
  <Conversation
    aria-label="Conversation"
    messageCount={list.length}
    virtualize
    rowKey={(index: number) => list[index]?.id ?? String(index)}
    positionKey={thread}
    positions={restorePositions}
    {controller}
    class="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]"
  >
    <ConversationViewport>
      <ConversationContent>
        {#snippet children({ rows }: Pick<ConversationState, "rows">)}
          {#each rows as r (r.index)}
            {const m = $derived(list[r.index])}
            {#if m}
              <ConversationRow value={m?.id ?? ""} index={r.index}>
                {#if m.role === "user"}
                  <p
                    data-message={m.id}
                    class="ms-auto w-fit max-w-[80%] rounded-2xl bg-[var(--kind-color-hover)] px-3.5 py-2"
                  >
                    {m.text}
                  </p>
                {:else}
                  <p data-message={m.id}>{m.text}</p>
                {/if}
              </ConversationRow>
            {/if}
          {/each}
        {/snippet}
      </ConversationContent>
    </ConversationViewport
    ><ConversationJump />
  </Conversation>
{/if}
