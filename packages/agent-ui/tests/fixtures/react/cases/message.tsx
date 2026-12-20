import type { MessageStatus } from "@kind-ui/agent-ui";
import type { MessageOptions, MessageRegenerateDetails } from "@kind-ui/agent-ui/core";
import { type ReactNode, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Composer, ComposerInput, ComposerStop, ComposerSubmit } from "../../../../src/react/composer.js";
import {
  Conversation,
  ConversationContent,
  ConversationRow,
  ConversationViewport,
} from "../../../../src/react/conversation.js";
import { KindAvatar, KindAvatarFallback } from "../../../../src/react/internal/avatar.js";
import { KindMenuItem } from "../../../../src/react/internal/menu.js";
import { KindToolbar, KindToolbarButton } from "../../../../src/react/internal/toolbar.js";
import { Markdown } from "../../../../src/react/markdown.js";
import {
  Message,
  MessageAuthor,
  MessageAvatar,
  MessageBranch,
  MessageBranchLabel,
  MessageBranchNext,
  MessageBranchPrevious,
  MessageContent,
  MessageCopy,
  MessageDelivery,
  MessageDuration,
  MessageEdit,
  MessageEditor,
  MessageHeader,
  MessageMore,
  MessageOutcome,
  MessageReadAloud,
  MessageRegenerate,
  MessageRegenerateContent,
  MessageRetrying,
  MessageTime,
  MessageToolbar,
} from "../../../../src/react/message.js";
import { answer } from "../../shared/markdown.js";
import {
  author,
  authored,
  delivery,
  outcomeError,
  outcomeText,
  regenerateOptions,
  timing,
} from "../../shared/message.js";

const replies = [
  "Retry with exponential backoff, and cap the number of attempts.",
  "Queue the request and retry it from a background job.",
  "Fail fast and let the caller decide whether to retry.",
];
const question = "How should the client handle a flaky upstream?";

const calls: string[] = [];
Object.assign(window, { kindMessage: { calls } });

function Actions({ children }: { children?: ReactNode }) {
  return (
    <KindToolbar aria-label="Message actions">
      <MessageCopy>
        <KindToolbarButton aria-label="Copy" />
      </MessageCopy>
      {children}
    </KindToolbar>
  );
}

function Assistant({ callbacks }: { callbacks: boolean }) {
  const [branch, setBranch] = useState(0);
  const text = replies[branch] as string;
  return (
    <Message
      aria-label="Assistant message"
      messageRole="assistant"
      text={text}
      {...(callbacks
        ? {
            branchIndex: branch,
            branchCount: replies.length,
            onBranchChange: (index: number) => setBranch(index),
            onRegenerate: () => calls.push("regenerate"),
            onCopy: (value: string) => calls.push(`copy:${value}`),
          }
        : {})}
    >
      <MessageAvatar>
        <KindAvatar>
          <KindAvatarFallback>AI</KindAvatarFallback>
        </KindAvatar>
      </MessageAvatar>
      <MessageContent>
        <Markdown source={text} />
      </MessageContent>
      <MessageToolbar>
        <MessageBranch>
          <MessageBranchPrevious />
          <MessageBranchLabel />
          <MessageBranchNext />
        </MessageBranch>
        <Actions>
          <MessageRegenerate>
            <KindToolbarButton aria-label="Regenerate" />
          </MessageRegenerate>
        </Actions>
      </MessageToolbar>
    </Message>
  );
}

const customRows = (
  <MessageRegenerateContent>
    {({ options }) =>
      options.map((option) => (
        <KindMenuItem key={option.id} value={option.id} label={option.label}>
          {option.label.toUpperCase()}
        </KindMenuItem>
      ))
    }
  </MessageRegenerateContent>
);

function WithOptions({ refusing, custom }: { refusing?: boolean; custom?: boolean }) {
  const [status, setStatus] = useState<MessageStatus>("complete");
  useEffect(() => {
    Object.assign(window, {
      kindRegenerate: { status: (value: MessageStatus) => flushSync(() => setStatus(value)) },
    });
  }, []);
  return (
    <Message
      aria-label="Assistant message"
      status={status}
      text={replies[0]}
      regenerateOptions={regenerateOptions}
      onRegenerate={(_text: string, details: MessageRegenerateDetails) => {
        calls.push(`regenerate:${details.optionId ?? ""}:${details.reason}:${details.source}`);
        if (refusing) details.cancel();
      }}
    >
      <MessageContent>{replies[0]}</MessageContent>
      <MessageToolbar>
        <Actions>
          <MessageRegenerate {...(custom ? { menuContent: customRows } : {})}>
            <KindToolbarButton aria-label="Regenerate" />
          </MessageRegenerate>
        </Actions>
      </MessageToolbar>
    </Message>
  );
}

// Copy writes the plain text, More the Markdown; its actions show only on hover.
function More() {
  return (
    <Message
      aria-label="Assistant message"
      text="Retry with backoff."
      markdown="Retry with **backoff**."
      onDownloadChat={() => calls.push("download-chat")}
      actionsVisibility="hover"
    >
      <MessageContent>
        <Markdown source="Retry with **backoff**." />
      </MessageContent>
      <MessageToolbar>
        <Actions>
          <MessageMore>
            <KindToolbarButton aria-label="More actions" />
          </MessageMore>
        </Actions>
      </MessageToolbar>
    </Message>
  );
}

// Reads until the test ends or stops it, recording each text and whether its signal aborted.
const reads: { text: string; stopped: boolean; end(): void }[] = [];
const speech = {
  speak: (text: string, signal: AbortSignal) =>
    new Promise<void>((resolve) => {
      const read = { text, stopped: false, end: resolve };
      reads.push(read);
      signal.onabort = () => {
        read.stopped = true;
        resolve();
      };
    }),
};
Object.assign(window, { kindSpeech: { reads } });

function ReadAloud() {
  return (
    <>
      {replies.slice(0, 2).map((reply) => (
        <Message key={reply} aria-label="Assistant message" text={reply} speech={speech}>
          <MessageContent>{reply}</MessageContent>
          <MessageToolbar>
            <Actions>
              <MessageReadAloud />
            </Actions>
          </MessageToolbar>
        </Message>
      ))}
    </>
  );
}

function User({ initial = question }: { initial?: string }) {
  const [text, setText] = useState(initial);
  return (
    <Message
      aria-label="User message"
      messageRole="user"
      text={text}
      onEdit={(next: string) => {
        calls.push(`edit:${next}`);
        setText(next);
      }}
    >
      <MessageContent>{text}</MessageContent>
      <MessageEditor />
      <MessageToolbar>
        <Actions>
          <MessageEdit>
            <KindToolbarButton aria-label="Edit" />
          </MessageEdit>
        </Actions>
      </MessageToolbar>
    </Message>
  );
}

function Chat() {
  const [reply, setReply] = useState<{ text: string; status: MessageStatus }>({
    text: "",
    status: "streaming",
  });
  useEffect(() => {
    Object.assign(window, {
      kindMessage: {
        calls,
        source: answer,
        append: (chunk: string) =>
          flushSync(() => setReply((current) => ({ ...current, text: current.text + chunk }))),
        finish: () => flushSync(() => setReply((current) => ({ ...current, status: "complete" }))),
      },
    });
  }, []);
  return (
    <Conversation
      aria-label="Conversation"
      messageCount={2}
      className="m-4 h-[40rem] w-[44rem] rounded-xl border border-[var(--kind-color-border)]"
    >
      <ConversationViewport>
        <ConversationContent>
          <ConversationRow value="q" index={0}>
            <User />
          </ConversationRow>
          <ConversationRow value="a" index={1}>
            <Message
              aria-label="Assistant message"
              messageRole="assistant"
              status={reply.status}
              text={reply.text}
              onRegenerate={() => calls.push("regenerate")}
            >
              <MessageContent>
                <Markdown source={reply.text} streaming={reply.status === "streaming"} />
              </MessageContent>
              <MessageToolbar>
                <Actions>
                  <MessageRegenerate>
                    <KindToolbarButton aria-label="Regenerate" />
                  </MessageRegenerate>
                </Actions>
              </MessageToolbar>
            </Message>
          </ConversationRow>
        </ConversationContent>
      </ConversationViewport>
    </Conversation>
  );
}

function Authored({ clock }: { clock?: boolean }) {
  return (
    <div className="m-4 flex w-[36rem] flex-col gap-2">
      {authored.map(({ id, text, ...rest }) => (
        <Message
          key={id}
          id={id}
          aria-label={`Message ${id}`}
          text={text}
          author={author}
          timeZone={timing.timeZone}
          {...(clock ? {} : { now: timing.now })}
          {...rest}
        >
          <MessageAvatar />
          <MessageHeader>
            <MessageAuthor />
            <MessageTime />
            <MessageDuration />
          </MessageHeader>
          <MessageContent>{text}</MessageContent>
        </Message>
      ))}
    </div>
  );
}

type Deferred = { resolve(): void; reject(): void };

function Outcomes() {
  const [statuses, setStatuses] = useState<Record<string, MessageStatus>>({
    stopped: "streaming",
    failed: "streaming",
    earlier: "error",
  });
  const [deferred] = useState<Deferred[]>([]);
  useEffect(() => {
    Object.assign(window, {
      kindOutcome: {
        calls,
        status: (id: string, value: MessageStatus) =>
          flushSync(() => setStatuses((current) => ({ ...current, [id]: value }))),
        settle: (ok: boolean) => deferred.shift()?.[ok ? "resolve" : "reject"](),
      },
    });
  }, [deferred]);
  const wait = (name: string) => (details: { reason: string; source: string }) => {
    calls.push(`${name}:${details.reason}:${details.source}`);
    return new Promise<void>((resolve, reject) => deferred.push({ resolve, reject }));
  };
  const rows = [
    { id: "stopped", label: "Stopped answer", props: { onContinue: wait("continue") } },
    { id: "failed", label: "Failed answer", props: { onRetry: wait("retry"), error: outcomeError } },
    { id: "earlier", label: "Earlier answer", props: { onRetry: wait("retry") } },
  ];
  return (
    <div className="m-4 flex w-[36rem] flex-col gap-6">
      {rows.map(({ id, label, props }) => (
        <Message key={id} id={id} aria-label={label} status={statuses[id]} text={outcomeText} {...props}>
          <MessageContent>{outcomeText}</MessageContent>
          <MessageOutcome />
        </Message>
      ))}
      <input aria-label="Reply" className="w-full" />
    </div>
  );
}

type DeliveryRow = Partial<Pick<MessageOptions, "delivery" | "retry" | "status">>;

function Delivery() {
  const [rows, setRows] = useState<Record<string, DeliveryRow>>({
    steering: { delivery: "steering" },
    queued: { delivery: "queued" },
    "not-sent": { delivery: "not-sent" },
    retrying: { status: "streaming", retry: delivery.retry },
  });
  const [gone, setGone] = useState<string[]>([]);
  const [deferred] = useState<Deferred[]>([]);
  useEffect(() => {
    Object.assign(window, {
      kindDelivery: {
        calls,
        set: (id: string, row: DeliveryRow) =>
          flushSync(() => setRows((current) => ({ ...current, [id]: row }))),
        remove: (id: string) => flushSync(() => setGone((current) => [...current, id])),
        settle: (ok: boolean) => deferred.shift()?.[ok ? "resolve" : "reject"](),
      },
    });
  }, [deferred]);
  const wait = (name: string) => (details: { reason: string; source: string }) => {
    calls.push(`${name}:${details.reason}:${details.source}`);
    return new Promise<void>((resolve, reject) => deferred.push({ resolve, reject }));
  };
  const user = (id: string, text: string, label: string) =>
    gone.includes(id) ? null : (
      <Message
        id={id}
        aria-label={label}
        messageRole="user"
        text={text}
        onWithdraw={wait("withdraw")}
        onResend={wait("resend")}
        {...rows[id]}
      >
        <MessageContent>{text}</MessageContent>
        <MessageDelivery />
      </Message>
    );
  return (
    <div className="m-4 flex w-[36rem] flex-col gap-6">
      <Message aria-label="Assistant message">
        <MessageContent>{delivery.answer}</MessageContent>
      </Message>
      {user("steering", delivery.steering, "Steering message")}
      {user("queued", delivery.queued, "Queued message")}
      {user("not-sent", delivery.notSent, "Unsent message")}
      <Message
        id="retrying"
        aria-label="Retrying answer"
        text={delivery.retrying}
        onRetryNow={wait("retry-now")}
        onCancelRetry={wait("cancel-retry")}
        onRetry={wait("retry")}
        {...rows.retrying}
      >
        <MessageContent>{delivery.retrying}</MessageContent>
        <MessageRetrying />
        <MessageOutcome />
      </Message>
      <Composer aria-label="Message" onSubmit={() => {}}>
        <ComposerInput aria-label="Prompt" />
        <ComposerSubmit />
        <ComposerStop />
      </Composer>
    </div>
  );
}

export const cases = {
  all: () => (
    <div className="m-4 flex w-[36rem] flex-col gap-6">
      <User />
      <Assistant callbacks />
    </div>
  ),
  "no-callbacks": () => (
    <div className="m-4 w-[36rem]">
      <Assistant callbacks={false} />
    </div>
  ),
  chat: () => <Chat />,
  more: () => <More />,
  "read-aloud": () => <ReadAloud />,
  options: () => (
    <div className="m-4 w-[36rem]">
      <WithOptions />
    </div>
  ),
  refusing: () => (
    <div className="m-4 w-[36rem]">
      <WithOptions refusing />
    </div>
  ),
  author: () => <Authored />,
  "author-clock": () => <Authored clock />,
  outcomes: () => <Outcomes />,
  delivery: () => <Delivery />,
  "custom-rows": () => (
    <div className="m-4 w-[36rem]">
      <WithOptions custom />
    </div>
  ),
};
