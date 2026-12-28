import {
  type ConversationStatus,
  type ConversationVisibleRange,
  createConversationController,
  createFollowController,
} from "@kind-ui/agent-ui/core";
import { memo, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Confirmation } from "../../../../src/react/confirmation.js";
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
} from "../../../../src/react/conversation.js";
import { request } from "../../shared/confirmation.js";
import {
  type ConversationRestore,
  type ConversationStates,
  earlierPager,
  conversationLines as lines,
  restorePositions,
  restoreRows,
  retryRecorder,
  turnPreviewFixture,
} from "../../shared/conversation.js";

type Message = { id: string; role: "user" | "assistant"; text: string };

const message = (serial: number, prefix = "m"): Message => ({
  id: `${prefix}${serial}`,
  role: serial % 2 === 0 ? "user" : "assistant",
  text: lines[serial % lines.length] as string,
});
const messages = (from: number, count: number, prefix?: string) =>
  Array.from({ length: count }, (_, i) => message(from + i, prefix));

function Bubble({ message }: { message: Message }) {
  return message.role === "user" ? (
    <p
      data-message={message.id}
      className="ms-auto w-fit max-w-[80%] rounded-2xl bg-[var(--kind-color-hover)] px-3.5 py-2"
    >
      {message.text}
    </p>
  ) : (
    <p data-message={message.id}>{message.text}</p>
  );
}

const Row = memo(function Row({ message, index }: { message: Message; index: number }) {
  return (
    <ConversationRow value={message.id} index={index}>
      <Bubble message={message} />
    </ConversationRow>
  );
});

function Chat({
  count,
  virtualize = false,
  turns = false,
  navigation = false,
}: {
  count: number;
  virtualize?: boolean;
  turns?: boolean;
  navigation?: boolean;
}) {
  const [all, setAll] = useState(() => messages(0, count));
  const [controller] = useState(createConversationController);
  const range = useRef<ConversationVisibleRange | null>(null);
  useEffect(() => {
    let appended = count;
    let older = 0;
    Object.assign(window, {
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
        visibleRange: () => range.current,
      },
    });
  }, [count, controller]);
  const row = (m: Message, index: number, key: string | number = m.id) => (
    <Row key={key} message={m} index={index} />
  );
  return (
    <Conversation
      aria-label="Conversation"
      messageCount={all.length}
      virtualize={virtualize}
      rowKey={(index) => all[index]?.id ?? String(index)}
      controller={controller}
      {...(navigation && {
        onVisibleRangeChange: (value) => {
          range.current = value;
        },
      })}
      {...(turns && { turnStart: (index: number) => all[index]?.role === "user" })}
      {...(turns && virtualize && { turnMarks: [0, 500, 998], turnPreview: turnPreviewFixture })}
      className="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]"
    >
      <ConversationViewport>
        <ConversationContent>
          {virtualize
            ? ({ rows }) =>
                rows.flatMap((r) => (all[r.index] ? [row(all[r.index] as Message, r.index, r.index)] : []))
            : [
                ...all.map((m, i) => row(m, i)),
                <ConversationEmpty key="empty">No messages yet.</ConversationEmpty>,
              ]}
        </ConversationContent>
      </ConversationViewport>
      <ConversationJump />
      {turns && virtualize ? <ConversationMarks /> : null}
    </Conversation>
  );
}

// A virtualized conversation that loads older messages, two pages, as the reader nears the top.
function Earlier() {
  const [all, setAll] = useState(() => messages(0, 40));
  const [hasEarlier, setHasEarlier] = useState(true);
  const [pager] = useState(() => {
    let older = 0;
    return earlierPager(
      (n) => {
        const added = messages(older, n, "o");
        older += n;
        setAll((list) => [...added, ...list]);
      },
      () => setHasEarlier(false),
      () => setAll((list) => [...list, ...messages(list.length, 1, "n")]),
    );
  });
  useEffect(() => {
    Object.assign(window, { kindEarlier: pager.handle });
  }, [pager]);
  return (
    <Conversation
      aria-label="Conversation"
      messageCount={all.length}
      virtualize
      rowKey={(index) => all[index]?.id ?? String(index)}
      onLoadEarlier={pager.load}
      hasEarlier={hasEarlier}
      className="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]"
    >
      <ConversationViewport>
        <ConversationContent>
          {({ rows }) => [
            <ConversationEarlier key="earlier" />,
            ...rows.flatMap((r) => {
              const m = all[r.index];
              return m ? [<Row key={r.index} message={m} index={r.index} />] : [];
            }),
          ]}
        </ConversationContent>
      </ConversationViewport>
      <ConversationJump />
    </Conversation>
  );
}

// Two threads in one virtualized conversation, switched by `positionKey`, each keeping its place in `restorePositions`.
function Restore({ count }: { count: number }) {
  const [threads, setThreads] = useState(() => ({ a: messages(0, count, "a"), b: messages(0, count, "b") }));
  const [thread, setThread] = useState<"a" | "b">("a");
  const [late, setLate] = useState(false);
  const [shown, setShown] = useState(true);
  const [controller] = useState(createConversationController);
  useEffect(() => {
    const restore: ConversationRestore = {
      show: (next) => flushSync(() => setThread(next)),
      showLate: (next) => {
        flushSync(() => {
          setLate(true);
          setThread(next);
        });
        flushSync(() => setLate(false));
      },
      remount: () => {
        flushSync(() => setShown(false));
        flushSync(() => setShown(true));
      },
      position: () => controller.position(),
      restore: (position) => controller.restore(position),
    };
    Object.assign(window, {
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
  }, [controller]);
  const list = late ? [] : threads[thread];
  if (!shown) return null;
  return (
    <Conversation
      aria-label="Conversation"
      messageCount={list.length}
      virtualize
      rowKey={(index) => list[index]?.id ?? String(index)}
      positionKey={thread}
      positions={restorePositions}
      controller={controller}
      className="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]"
    >
      <ConversationViewport>
        <ConversationContent>
          {({ rows }) =>
            rows.flatMap((r) => {
              const m = list[r.index];
              return m ? [<Row key={r.index} message={m} index={r.index} />] : [];
            })
          }
        </ConversationContent>
      </ConversationViewport>
      <ConversationJump />
    </Conversation>
  );
}

function Remount() {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    Object.assign(window, { kindRemount: () => flushSync(() => setShown((current) => !current)) });
  }, []);
  return shown ? <Chat count={31} /> : null;
}

function States({
  initial,
  canRetry = true,
  overrides,
  fallback,
}: {
  initial: ConversationStatus;
  canRetry?: boolean;
  overrides?: boolean;
  fallback?: boolean;
}) {
  const fallbackRef = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<{ status: ConversationStatus; count: number; error?: string }>({
    status: initial,
    count: 0,
  });
  const [retry] = useState(retryRecorder);
  useEffect(() => {
    const states: ConversationStates = {
      set: (status, count = 0, error) => setView({ status, count, ...(error !== undefined && { error }) }),
      resolveRetry: retry.resolveRetry,
      rejectRetry: retry.rejectRetry,
      retries: retry.retries,
    };
    Object.assign(window, { kindConversationStates: states });
  }, [retry]);
  return (
    <>
      {fallback && (
        <button type="button" ref={fallbackRef}>
          Composer
        </button>
      )}
      <Conversation
        aria-label="Conversation"
        {...(overrides && { role: "region", "aria-live": "off" })}
        {...(fallback && { focusFallback: () => fallbackRef.current })}
        messageCount={view.count}
        status={view.status}
        {...(view.error !== undefined && { error: view.error })}
        {...(canRetry && { onRetry: retry.onRetry })}
        className="m-4 h-[28rem] w-[32rem] max-w-[calc(100%-2rem)] rounded-xl border border-[var(--kind-color-border)]"
      >
        <ConversationViewport {...(overrides && { tabIndex: -1 })}>
          <ConversationContent>
            {messages(0, view.count).map((m, i) => (
              <Row key={m.id} message={m} index={i} />
            ))}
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
  const viewport = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(10);
  const [connected, setConnected] = useState(true);
  const [follow] = useState(() =>
    createFollowController({
      initialCount: 10,
      scrollToIndex: (index, { behavior }) => viewport.current?.scrollTo({ top: index * 24, behavior }),
    }),
  );
  useEffect(() => {
    if (connected && viewport.current) return follow.connect(viewport.current);
  }, [connected, follow]);
  useEffect(() => follow.update(count), [count, follow]);
  return (
    <>
      <div ref={viewport} data-host-scroller className="h-32 overflow-auto" tabIndex={-1}>
        {Array.from({ length: count }, (_, index) => (
          <p key={index} className="h-6">
            Message {index + 1}
          </p>
        ))}
      </div>
      <ConversationJump controller={follow} />
      <FollowMinimap
        className="h-32"
        followController={follow}
        turns={[
          { index: 0, offset: 0, preview: { title: "First turn", excerpt: "Opening reply" } },
          { index: 2, offset: 48, preview: { title: "Next turn" } },
        ]}
      />
      <button type="button" onClick={() => setCount((value) => value + 1)}>
        Append
      </button>
      <button type="button" onClick={() => setConnected(false)}>
        Disconnect
      </button>
    </>
  );
}

function InlineApproval() {
  const [pending, setPending] = useState(true);
  return (
    <Conversation messageCount={1} aria-label="Conversation">
      <ConversationViewport>
        <ConversationContent>
          <ConversationRow value="approval" index={0}>
            {pending ? (
              <Confirmation approval={request("requested")} onApprove={() => setPending(false)} />
            ) : (
              <p>Approved</p>
            )}
          </ConversationRow>
        </ConversationContent>
      </ConversationViewport>
    </Conversation>
  );
}

export const cases = {
  approval: () => <InlineApproval />,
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
