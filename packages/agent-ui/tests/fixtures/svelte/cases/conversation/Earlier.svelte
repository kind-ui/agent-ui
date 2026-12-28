<script lang="ts">
  import type { ConversationState } from "@kind-ui/agent-ui/core";
  import {
    Conversation,
    ConversationContent,
    ConversationEarlier,
    ConversationJump,
    ConversationRow,
    ConversationViewport,
  } from "../../../../../src/svelte/conversation/index.js";
  import { earlierPager } from "../../../shared/conversation.js";
  import { expose } from "../../../shared/expose.js";

  // A virtualized conversation that loads older messages, two pages, as the reader nears the top.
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

  let all = $state.raw(messages(0, 40, "m"));
  let hasEarlier = $state(true);
  let older = 0;
  const pager = earlierPager(
    (n) => {
      const added = messages(older, n, "o");
      older += n;
      all = [...added, ...all];
    },
    () => (hasEarlier = false),
    () => (all = [...all, ...messages(all.length, 1, "n")]),
  );
  expose({ kindEarlier: pager.handle });
</script>

<Conversation
  aria-label="Conversation"
  messageCount={all.length}
  virtualize
  rowKey={(index: number) => all[index]?.id ?? String(index)}
  onLoadEarlier={pager.load}
  {hasEarlier}
  class="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]"
>
  <ConversationViewport>
    <ConversationContent>
      {#snippet children({ rows }: Pick<ConversationState, "rows">)}
        <ConversationEarlier />
        {#each rows as r (r.index)}
          {const m = $derived(all[r.index])}
          {#if m}
            <ConversationRow value={m.id} index={r.index}>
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
