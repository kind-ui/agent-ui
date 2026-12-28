<script module lang="ts">
  export const variants = [
    "host-scroller",
    "chat",
    "empty",
    "chat-10",
    "chat-500",
    "virtual",
    "navigation",
    "turns",
    "turns-virtual",
    "remount",
    "restore",
    "earlier",
    "loading",
    "error",
    "error-plain",
    "welcome",
  ];
</script>

<script lang="ts">
  import {
    type ConversationState,
    type ConversationStatus,
    type ConversationVisibleRange,
    createConversationController,
  } from "@kind-ui/agent-ui/core";
  import { flushSync } from "svelte";
  import {
    Conversation,
    ConversationContent,
    ConversationEmpty,
    ConversationEmptyDescription,
    ConversationEmptyTitle,
    ConversationError,
    ConversationJump,
    ConversationMarks,
    ConversationLoading,
    ConversationRow,
    ConversationSkeleton,
    ConversationViewport,
  } from "../../../../src/svelte/conversation/index.js";
  import {
    type ConversationStates,
    restoreRows,
    retryRecorder,
    conversationLines as lines,
    turnPreviewFixture,
  } from "../../shared/conversation.js";
  import { expose } from "../../shared/expose.js";
  import Earlier from "./conversation/Earlier.svelte";
  import HostScroller from "./conversation/HostScroller.svelte";
  import Restore from "./conversation/Restore.svelte";

  type Message = { id: string; role: "user" | "assistant"; text: string };

  let { variant, params }: { variant: string; params: URLSearchParams } = $props();

  const message = (serial: number, prefix = "m"): Message => ({
    id: `${prefix}${serial}`,
    role: serial % 2 === 0 ? "user" : "assistant",
    text: lines[serial % lines.length] as string,
  });
  const messages = (from: number, count: number, prefix?: string) =>
    Array.from({ length: count }, (_, i) => message(from + i, prefix));

  const counts: Record<string, number> = {
    chat: 31,
    empty: 0,
    "chat-10": 10,
    "chat-500": 500,
    virtual: 1000,
    navigation: 1000,
    turns: 32,
    "turns-virtual": 1000,
    remount: 31,
  };
  const initials: Record<string, ConversationStatus> = { loading: "loading", error: "error", "error-plain": "error" };
  const frame = "m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]";

  let count = $derived(counts[variant] ?? 0);
  let virtualize = $derived(["virtual", "turns-virtual", "navigation"].includes(variant));
  let turnStart = $derived(
    variant.startsWith("turns") ? (index: number) => all[index]?.role === "user" : undefined,
  );
  let all = $derived(messages(0, count));
  let controller = $state.raw(createConversationController());
  let shown = $state(true);
  let appended: number | undefined;
  let older = 0;
  let range: ConversationVisibleRange | null = null;

  let view: { status: ConversationStatus; count: number; error?: string } = $derived({
    status: initials[variant] ?? "ready",
    count: 0,
  });
  const retry = retryRecorder();
  let canRetry = $derived(variant !== "error-plain");
  let overrides = $derived(params.has("overrides"));
  let fallback = $derived(params.has("fallback"));
  let composer = $state<HTMLButtonElement>();

  const states: ConversationStates = {
    set: (status, count = 0, error) => (view = { status, count, ...(error !== undefined && { error }) }),
    resolveRetry: retry.resolveRetry,
    rejectRetry: retry.rejectRetry,
    retries: retry.retries,
  };
  expose({
    kindConversationStates: states,
    kindConversation: {
      append: (n = 1) => {
        appended ??= count;
        const added = messages(appended, n);
        appended += n;
        all = [...all, ...added];
      },
      prepend: (n = 1) => {
        const added = messages(older, n, "o");
        older += n;
        controller.prepend();
        all = [...added, ...all];
      },
      stream: (chunk: string) =>
        (all = all.map((m, i) => (i === all.length - 1 ? { ...m, text: m.text + chunk } : m))),
      remove: (n = 1) => (all = all.slice(0, -n)),
      visibleRange: () => range,
    },
    kindRemount: () =>
      flushSync(() => {
        shown = !shown;
        if (!shown) return;
        all = messages(0, count);
        controller = createConversationController();
        appended = undefined;
        older = 0;
      }),
  });
</script>

{#snippet bubble(message: Message)}
  {#if message.role === "user"}
    <p
      data-message={message.id}
      class="ms-auto w-fit max-w-[80%] rounded-2xl bg-[var(--kind-color-hover)] px-3.5 py-2"
    >
      {message.text}
    </p>
  {:else}
    <p data-message={message.id}>{message.text}</p>
  {/if}
{/snippet}

{#snippet row(message: Message, index: number)}
  <ConversationRow value={message.id} {index}>{@render bubble(message)}</ConversationRow>
{/snippet}

{#if variant === "host-scroller"}
  <HostScroller />
{:else if variant === "restore"}
  <Restore count={restoreRows(params)} />
{:else if variant === "earlier"}
  <Earlier />
{:else if variant in counts}
  {#if shown}
    <Conversation
      aria-label="Conversation"
      messageCount={all.length}
      {virtualize}
      rowKey={(index: number) => all[index]?.id ?? String(index)}
      {controller}
      onVisibleRangeChange={variant === "navigation" ? (value) => { range = value; } : undefined}
      {turnStart}
      turnMarks={variant === "turns-virtual" ? [0, 500, 998] : undefined}
      turnPreview={variant === "turns-virtual" ? turnPreviewFixture : undefined}
      class={frame}
    >
      <ConversationViewport>
        <ConversationContent>
          {#snippet children({ rows }: Pick<ConversationState, "rows">)}
            {#if virtualize}
              {#each rows as r (r.index)}
                {const m = $derived(all[r.index])}
                {#if m}{@render row(m, r.index)}{/if}
              {/each}
            {:else}
              {#each all as m, i (m.id)}{@render row(m, i)}{/each}<ConversationEmpty
              >No messages yet.</ConversationEmpty>
            {/if}
          {/snippet}
        </ConversationContent>
      </ConversationViewport
      ><ConversationJump />{#if variant === "turns-virtual"}<ConversationMarks />{/if}
    </Conversation>
  {/if}
{:else}
  {#if fallback}<button type="button" bind:this={composer}>Composer</button>{/if}
  <Conversation
    aria-label="Conversation"
    role={overrides ? "region" : undefined}
    aria-live={overrides ? "off" : undefined}
    focusFallback={fallback ? () => composer : undefined}
    messageCount={view.count}
    status={view.status}
    error={view.error}
    onRetry={canRetry ? retry.onRetry : undefined}
    class="m-4 h-[28rem] w-[32rem] max-w-[calc(100%-2rem)] rounded-xl border border-[var(--kind-color-border)]"
  >
    <ConversationViewport tabindex={overrides ? -1 : undefined}>
      <ConversationContent>
        {#each messages(0, view.count) as m, i (m.id)}{@render row(m, i)}{/each}<ConversationSkeleton
                /><ConversationLoading
        /><ConversationError
        /><ConversationEmpty>
          <ConversationEmptyTitle>What can I help with?</ConversationEmptyTitle
          ><ConversationEmptyDescription>Ask about your code, your docs or your last deploy.</ConversationEmptyDescription>
        </ConversationEmpty>
      </ConversationContent>
    </ConversationViewport
    ><ConversationJump />
  </Conversation>
{/if}
