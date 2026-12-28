import {
  type ConversationStatus,
  type ConversationVisibleRange,
  createConversationController,
} from "@kind-ui/agent-ui/core";
import { createMemo, createSignal, For, flush, onCleanup, onSettled, Show } from "solid-js";
import {
  Conversation,
  ConversationContent,
  ConversationEarlier,
  ConversationEmpty,
  ConversationEmptyDescription,
  ConversationEmptyTitle,
  ConversationError,
  ConversationJump,
  ConversationLoading,
  ConversationMarks,
  ConversationRow,
  ConversationSkeleton,
  ConversationViewport,
  FollowMinimap,
} from "../../../../src/solid/conversation.js";
import {
  type ConversationRestore,
  type ConversationStates,
  earlierPager,
  fixtureFollow,
  hostTurns,
  conversationLines as lines,
  restorePositions,
  restoreRows,
  retryRecorder,
  turnPreviewFixture,
} from "../../shared/conversation.js";
import { expose } from "../../shared/expose.js";

type Message = { id: string; role: "user" | "assistant"; text: string };

const message = (serial: number, prefix = "m"): Message => ({
  id: `${prefix}${serial}`,
  role: serial % 2 === 0 ? "user" : "assistant",
  text: lines[serial % lines.length] as string,
});
const messages = (from: number, count: number, prefix?: string) =>
  Array.from({ length: count }, (_, i) => message(from + i, prefix));

function Bubble(props: { message: Message }) {
  const id = createMemo(() => props.message.id);
  return (
    <Show when={props.message.role === "user"} fallback={<p data-message={id()}>{props.message.text}</p>}>
      <p
        data-message={id()}
        class="ms-auto w-fit max-w-[80%] rounded-2xl bg-[var(--kind-color-hover)] px-3.5 py-2"
      >
        {props.message.text}
      </p>
    </Show>
  );
}

function Row(props: { message: Message; index: number }) {
  return (
    <ConversationRow value={props.message.id} index={props.index}>
      <Bubble message={props.message} />
    </ConversationRow>
  );
}

function Chat(props: { count: number; virtualize?: boolean; turns?: boolean; navigation?: boolean }) {
  const [all, setAll] = createSignal(messages(0, props.count));
  const controller = createConversationController();
  let range: ConversationVisibleRange | null = null;
  onSettled(() => {
    let appended = props.count;
    let older = 0;
    expose({
      kindConversation: {
        append: (n = 1) => {
          const added = messages(appended, n);
          appended += n;
          setAll((list) => [...list, ...added]);
        },
        prepend: (n = 1) => {
          const added = messages(older, n, "o");
          older += n;
          controller.prepend();
          setAll((list) => [...added, ...list]);
        },
        stream: (chunk: string) =>
          setAll((list) => list.map((m, i) => (i === list.length - 1 ? { ...m, text: m.text + chunk } : m))),
        remove: (n = 1) => setAll((list) => list.slice(0, -n)),
        visibleRange: () => range,
      },
    });
  });
  return (
    <Conversation
      aria-label="Conversation"
      messageCount={all().length}
      virtualize={props.virtualize ?? false}
      rowKey={(index) => all()[index]?.id ?? String(index)}
      controller={controller}
      onVisibleRangeChange={
        props.navigation
          ? (value) => {
              range = value;
            }
          : undefined
      }
      turnStart={props.turns ? (index) => all()[index]?.role === "user" : undefined}
      turnMarks={props.turns && props.virtualize ? [0, 500, 998] : undefined}
      turnPreview={props.turns && props.virtualize ? turnPreviewFixture : undefined}
      class="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]"
    >
      <ConversationViewport>
        <ConversationContent>
          {props.virtualize
            ? (state) => (
                <For each={state.rows} keyed={(r) => r.index}>
                  {(r) => (
                    <Show when={all()[r().index]}>{(m) => <Row message={m()} index={r().index} />}</Show>
                  )}
                </For>
              )
            : [
                <For each={all()} keyed={(m) => m.id}>
                  {(m, i) => <Row message={m()} index={i()} />}
                </For>,
                <ConversationEmpty>No messages yet.</ConversationEmpty>,
              ]}
        </ConversationContent>
      </ConversationViewport>
      <ConversationJump />
      <Show when={props.turns && props.virtualize}>
        <ConversationMarks />
      </Show>
    </Conversation>
  );
}

// A virtualized conversation that loads older messages, two pages, as the reader nears the top.
function Earlier() {
  const [all, setAll] = createSignal(messages(0, 40));
  const [hasEarlier, setHasEarlier] = createSignal(true);
  let older = 0;
  const pager = earlierPager(
    (n) => {
      const added = messages(older, n, "o");
      older += n;
      setAll((list) => [...added, ...list]);
    },
    () => setHasEarlier(false),
    () => setAll((list) => [...list, ...messages(list.length, 1, "n")]),
  );
  onSettled(() => expose({ kindEarlier: pager.handle }));
  return (
    <Conversation
      aria-label="Conversation"
      messageCount={all().length}
      virtualize
      rowKey={(index) => all()[index]?.id ?? String(index)}
      onLoadEarlier={pager.load}
      hasEarlier={hasEarlier()}
      class="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]"
    >
      <ConversationViewport>
        <ConversationContent>
          {(state) => (
            <>
              <ConversationEarlier />
              <For each={state.rows} keyed={(r) => r.index}>
                {(r) => <Show when={all()[r().index]}>{(m) => <Row message={m()} index={r().index} />}</Show>}
              </For>
            </>
          )}
        </ConversationContent>
      </ConversationViewport>
      <ConversationJump />
    </Conversation>
  );
}

// Two threads in one virtualized conversation, switched by `positionKey`, each keeping its place in `restorePositions`.
function Restore(props: { count: number }) {
  const [threads, setThreads] = createSignal({
    a: messages(0, props.count, "a"),
    b: messages(0, props.count, "b"),
  });
  const [thread, setThread] = createSignal<"a" | "b">("a");
  const [late, setLate] = createSignal(false);
  const [shown, setShown] = createSignal(true);
  const controller = createConversationController();
  const list = () => (late() ? [] : threads()[thread()]);
  onSettled(() => {
    const restore: ConversationRestore = {
      show: (next) => {
        setThread(next);
        flush();
      },
      showLate: (next) => {
        setLate(true);
        setThread(next);
        flush();
        setLate(false);
        flush();
      },
      remount: () => {
        setShown(false);
        flush();
        setShown(true);
        flush();
      },
      position: () => controller.position(),
      restore: (position) => controller.restore(position),
    };
    expose({
      kindRestore: restore,
      kindConversation: {
        append: (n = 1) =>
          setThreads((all) => ({ ...all, a: [...all.a, ...messages(all.a.length, n, "a")] })),
        stream: (chunk: string) =>
          setThreads((all) => ({
            ...all,
            a: all.a.map((m, i) => (i === all.a.length - 1 ? { ...m, text: m.text + chunk } : m)),
          })),
      },
    });
  });
  return (
    <Show when={shown()}>
      <Conversation
        aria-label="Conversation"
        messageCount={list().length}
        virtualize
        rowKey={(index) => list()[index]?.id ?? String(index)}
        positionKey={thread()}
        positions={restorePositions}
        controller={controller}
        class="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]"
      >
        <ConversationViewport>
          <ConversationContent>
            {(state) => (
              <For each={state.rows} keyed={(r) => r.index}>
                {(r) => (
                  <Show when={list()[r().index]}>{(m) => <Row message={m()} index={r().index} />}</Show>
                )}
              </For>
            )}
          </ConversationContent>
        </ConversationViewport>
        <ConversationJump />
      </Conversation>
    </Show>
  );
}

function Remount() {
  const [shown, setShown] = createSignal(true);
  onSettled(() =>
    expose({
      kindRemount: () => {
        setShown((current) => !current);
        flush();
      },
    }),
  );
  return (
    <Show when={shown()}>
      <Chat count={31} />
    </Show>
  );
}

function States(props: {
  initial: ConversationStatus;
  canRetry?: boolean;
  overrides?: boolean;
  fallback?: boolean;
}) {
  let composer: HTMLButtonElement | undefined;
  const [view, setView] = createSignal<{ status: ConversationStatus; count: number; error?: string }>({
    status: props.initial,
    count: 0,
  });
  const retry = retryRecorder();
  onSettled(() => {
    const states: ConversationStates = {
      set: (status, count = 0, error) => setView({ status, count, ...(error !== undefined && { error }) }),
      resolveRetry: retry.resolveRetry,
      rejectRetry: retry.rejectRetry,
      retries: retry.retries,
    };
    expose({ kindConversationStates: states });
  });
  return (
    <>
      <Show when={props.fallback}>
        <button type="button" ref={composer}>
          Composer
        </button>
      </Show>
      <Conversation
        aria-label="Conversation"
        role={props.overrides ? "region" : undefined}
        aria-live={props.overrides ? "off" : undefined}
        focusFallback={props.fallback ? () => composer : undefined}
        messageCount={view().count}
        status={view().status}
        error={view().error}
        onRetry={props.canRetry === false ? undefined : retry.onRetry}
        class="m-4 h-[28rem] w-[32rem] max-w-[calc(100%-2rem)] rounded-xl border border-[var(--kind-color-border)]"
      >
        <ConversationViewport tabIndex={props.overrides ? -1 : undefined}>
          <ConversationContent>
            <For each={messages(0, view().count)} keyed={(m) => m.id}>
              {(m, i) => <Row message={m()} index={i()} />}
            </For>
            <ConversationSkeleton />
            <ConversationLoading />
            <ConversationError />
            <ConversationEmpty>
              <ConversationEmptyTitle>What can I help with?</ConversationEmptyTitle>
              <ConversationEmptyDescription>
                Ask about your code, your docs or your last deploy.
              </ConversationEmptyDescription>
            </ConversationEmpty>
          </ConversationContent>
        </ConversationViewport>
        <ConversationJump />
      </Conversation>
    </>
  );
}

function HostScroller() {
  let viewport: HTMLDivElement | undefined;
  const follow = fixtureFollow(() => viewport);
  let disconnect: (() => void) | undefined;
  onSettled(() => {
    if (viewport) disconnect = follow.connect(viewport);
  });
  onCleanup(() => disconnect?.());
  return (
    <>
      <div ref={viewport} data-host-scroller class="h-32 overflow-auto">
        <For each={Array.from({ length: 10 }, (_, index) => index + 1)}>
          {(number) => <p class="h-6">Message {number}</p>}
        </For>
      </div>
      <ConversationJump controller={follow} />
      <FollowMinimap class="h-32" followController={follow} turns={hostTurns} />
    </>
  );
}

export const cases = {
  "host-scroller": () => <HostScroller />,
  chat: () => <Chat count={31} />,
  empty: () => <Chat count={0} />,
  "chat-10": () => <Chat count={10} />,
  "chat-500": () => <Chat count={500} />,
  virtual: () => <Chat count={1000} virtualize />,
  navigation: () => <Chat count={1000} virtualize navigation />,
  turns: () => <Chat count={32} turns />,
  "turns-virtual": () => <Chat count={1000} virtualize turns />,
  remount: () => <Remount />,
  restore: (params: URLSearchParams) => <Restore count={restoreRows(params)} />,
  earlier: () => <Earlier />,
  loading: () => <States initial="loading" />,
  error: (params: URLSearchParams) => (
    <States initial="error" overrides={params.has("overrides")} fallback={params.has("fallback")} />
  ),
  "error-plain": () => <States initial="error" canRetry={false} />,
  welcome: () => <States initial="ready" />,
};
