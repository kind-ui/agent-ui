"use client";

import type { Source } from "@kind-ui/agent-ui";
import {
  type ApprovalRules,
  type ChatActions,
  type ChatLike,
  type ChatView,
  type ChatViewMessage,
  type ChatViewOptions,
  type ChatViewPart,
  type ChatViewState,
  createChatView,
  type ToolTitles,
  type ToolViews,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import type { AttachmentItem } from "@kind-ui/agent-ui/core";
import { type ComponentProps, memo, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Attachments } from "./attachments.js";
import {
  Composer,
  ComposerAttach,
  ComposerAttachments,
  ComposerInput,
  type ComposerProps,
  ComposerStop,
  ComposerSubmit,
} from "./composer.js";
import {
  Conversation,
  ConversationContent,
  ConversationEmpty,
  ConversationEmptyDescription,
  ConversationEmptyTitle,
  ConversationJump,
  ConversationRow,
  ConversationViewport,
} from "./conversation.js";
import { Markdown } from "./markdown.js";
import { Message, MessageContent, MessageOutcome } from "./message.js";
import { Reasoning } from "./reasoning.js";
import { Sources } from "./sources.js";
import { Tool } from "./tool.js";

type UIMessage = ChatLike["messages"][number];

// One view per chat, shared by every component given it, so the conversation shows the message the composer's Stop
// stopped. A chat is known by its `sendMessage`, which every binding keeps for the chat's life.
const views = new WeakMap<object, ChatView<never>>();

function viewOf<UI extends UIMessage>(chat: ChatLike<UI>, options?: ChatViewOptions<UI>): ChatView<UI> {
  let view = views.get(chat.sendMessage) as ChatView<UI> | undefined;
  if (!view) {
    view = createChatView(options);
    views.set(chat.sendMessage, view as ChatView<never>);
  } else if (options) view.setOptions(options);
  return view;
}

/** What `useChatView` returns: the chat as the components show it, and its handlers. */
export interface ChatViewResult<UI extends UIMessage = UIMessage> extends ChatViewState<UI> {
  /** Stable for the chat's life, so rows that take them don't render again. */
  actions: ChatActions;
}

const isRunning = (status: ChatLike["status"]) => status === "submitted" || status === "streaming";

// `useChat()` returns a new object on every render; the handlers read the newest one when called, so they stay the
// same for the chat's life.
function useChatActions<UI extends UIMessage>(chat: ChatLike<UI>): ChatActions {
  const latest = useRef(chat);
  useLayoutEffect(() => {
    latest.current = chat;
  });
  const [actions, setActions] = useState(() => chatActions(latest, chat.sendMessage));
  if (actions.key !== chat.sendMessage) setActions(chatActions(latest, chat.sendMessage));
  return actions;
}

function chatActions<UI extends UIMessage>(
  latest: { current: ChatLike<UI> },
  key: unknown,
): ChatActions & { key: unknown } {
  const live: ChatLike<UI> = {
    get id() {
      return latest.current.id;
    },
    get messages() {
      return latest.current.messages;
    },
    get status() {
      return latest.current.status;
    },
    get error() {
      return latest.current.error;
    },
    sendMessage: (message) => latest.current.sendMessage(message),
    regenerate: (options) => latest.current.regenerate(options),
    stop: () => latest.current.stop(),
    addToolApprovalResponse: (response) => latest.current.addToolApprovalResponse(response),
  };
  const run = () => viewOf(latest.current).actions(live);
  return {
    key,
    submit: (draft) => run().submit(draft),
    stop: () => run().stop(),
    retry: (messageId) => run().retry(messageId),
    approve: (approval, decision) => run().approve(approval, decision),
    deny: (approval, decision) => run().deny(approval, decision),
    alwaysAllow: (approval, decision) => run().alwaysAllow(approval, decision),
  };
}

/**
 * Maps `useChat()`'s return for the components, on every render. Every component given the same chat shares one
 * view.
 */
export function useChatView<UI extends UIMessage>(
  chat: ChatLike<UI>,
  options?: ChatViewOptions<UI>,
): ChatViewResult<UI> {
  const actions = useChatActions(chat);
  return { ...viewOf(chat, options).read(chat), actions };
}

export type ChatConversationProps<UI extends UIMessage = UIMessage> = Omit<
  ComponentProps<typeof Conversation>,
  // Every message renders, so the conversation isn't virtualized.
  "messageCount" | "children" | "virtualize" | "rowKey" | "estimateRowHeight" | "onRowsChange"
> & {
  /** `useChat()`'s return. */
  chat: ChatLike<UI>;
  /** How each tool shows, by name: its `heading`, or `hidden`. */
  tools?: ToolViews<UI>;
  /** Titles by tool name, as in 0.9. A tool's `heading` wins. */
  toolTitles?: ToolTitles;
  /** Always allow rules and request expiry, from `createApprovalRules`. A tool offers Always allow with `always`. */
  approvals?: ApprovalRules;
  /** Shown while there are no messages. */
  emptyTitle?: ReactNode;
  emptyDescription?: ReactNode;
};

/** The chat's messages in a Conversation, each a Message whose parts render through `ChatMessageParts`. */
export function ChatConversation<UI extends UIMessage>({
  chat,
  tools,
  toolTitles,
  approvals,
  emptyTitle,
  emptyDescription,
  ...props
}: ChatConversationProps<UI>) {
  const { messages, actions } = useChatView(chat, { tools, toolTitles, approvals });
  return (
    <Conversation messageCount={messages.length} {...props}>
      <ConversationViewport>
        <ConversationContent>
          {messages.map((message, index) => (
            <ChatRow key={message.id} message={message} index={index} actions={actions} />
          ))}
          {emptyTitle !== undefined || emptyDescription !== undefined ? (
            <ConversationEmpty>
              {emptyTitle !== undefined ? (
                <ConversationEmptyTitle>{emptyTitle}</ConversationEmptyTitle>
              ) : null}
              {emptyDescription !== undefined ? (
                <ConversationEmptyDescription>{emptyDescription}</ConversationEmptyDescription>
              ) : null}
            </ConversationEmpty>
          ) : null}
        </ConversationContent>
      </ConversationViewport>
      <ConversationJump />
    </Conversation>
  );
}

// Earlier messages keep their objects, so a streamed chunk renders only the last row.
const ChatRow = memo(function ChatRow({
  message,
  index,
  actions,
}: {
  message: ChatViewMessage;
  index: number;
  actions: ChatActions;
}) {
  return (
    <ConversationRow value={message.id} index={index}>
      <Message
        aria-label={message.role === "user" ? "Your message" : "Assistant message"}
        messageRole={message.role}
        status={message.status}
        error={message.error?.message}
        onRetry={() => actions.retry(message.id)}
      >
        <MessageContent>
          <ChatMessageParts message={message} actions={actions} />
        </MessageContent>
        <MessageOutcome />
      </Message>
    </ConversationRow>
  );
});

export interface ChatMessagePartsProps<UI extends UIMessage = UIMessage> {
  /** A message from `useChatView(chat).messages`. */
  message: ChatViewMessage<UI>;
  /** `useChatView(chat).actions`, which a tool's approval calls. */
  actions: ChatActions;
}

/**
 * One message's parts: text as Markdown, reasoning as Reasoning, each tool call as a Tool, its files as Attachments
 * before them and its sources as one Sources after them. Data parts render nothing.
 */
export function ChatMessageParts<UI extends UIMessage>({ message, actions }: ChatMessagePartsProps<UI>) {
  const parts = message.parts as ChatViewPart[];
  const files: AttachmentItem[] = [];
  const sources: Source[] = [];
  for (const part of parts) {
    if (part.type === "file")
      files.push({ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url });
    if (part.type === "source") sources.push(part.source);
  }
  return (
    <>
      {files.length > 0 ? <Attachments aria-label="Files" items={files} /> : null}
      {parts.map((part) => (
        <ChatPart key={part.id} part={part} actions={actions} />
      ))}
      {sources.length > 0 ? <Sources sources={sources} /> : null}
    </>
  );
}

function ChatPart({ part, actions }: { part: ChatViewPart; actions: ChatActions }) {
  if (part.type === "text") return <Markdown source={part.text} streaming={part.state === "streaming"} />;
  if (part.type === "reasoning") {
    return <Reasoning status={part.state === "streaming" ? "running" : "complete"} text={part.text} />;
  }
  if (part.type === "step" && part.step.kind === "tool") {
    const { call, error, alwaysScope: scope } = part.step;
    const approval = call.approval;
    return (
      <Tool
        call={call}
        error={error}
        onApprove={(decision) => approval && actions.approve(approval, decision)}
        onDeny={(decision) => approval && actions.deny(approval, decision)}
        onAlwaysAllow={scope ? (decision) => approval && actions.alwaysAllow(approval, decision) : undefined}
        alwaysTarget={call.name}
        alwaysScope={scope}
      />
    );
  }
  return null;
}

export type ChatComposerProps<UI extends UIMessage = UIMessage> = Omit<
  ComposerProps,
  "onSubmit" | "onStop" | "running"
> & {
  /** `useChat()`'s return. */
  chat: ChatLike<UI>;
  /** The default prompt's placeholder. */
  placeholder?: string;
};

/**
 * A Composer that sends to the chat and stops it. Without `children` it has attachments, a prompt, Attach, Send and
 * Stop; `children` replace them, as Composer's do. Children made in the component that calls `useChat()` render
 * again on every chunk, so make them in a component of their own.
 */
export function ChatComposer<UI extends UIMessage>({ chat, ...props }: ChatComposerProps<UI>) {
  const actions = useChatActions(chat);
  return <ChatComposerForm running={isRunning(chat.status)} actions={actions} {...props} />;
}

// Kept from rendering again while the chat streams: only `running` changes it, unless the host passes `children`
// it makes on every render.
const ChatComposerForm = memo(function ChatComposerForm({
  running,
  actions,
  placeholder,
  children,
  ...props
}: Omit<ChatComposerProps, "chat"> & { running: boolean; actions: ChatActions }) {
  return (
    <Composer running={running} onSubmit={actions.submit} onStop={actions.stop} {...props}>
      {children ?? (
        <>
          <ComposerAttachments />
          <ComposerInput aria-label="Prompt" placeholder={placeholder} />
          <ComposerAttach />
          <ComposerSubmit />
          <ComposerStop />
        </>
      )}
    </Composer>
  );
});
