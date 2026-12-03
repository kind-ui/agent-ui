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
import type { ComponentProps, JSX } from "@solidjs/web";
import { AbstractChat, type ChatInit, type ChatState, type ChatStatus, type UIMessage } from "ai";
import { type Accessor, createMemo, createSignal, For, Match, omit, Show, Switch, snapshot } from "solid-js";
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

// A store's messages are proxies, which `structuredClone` refuses, so each is unwrapped first.
const clone = <T,>(thing: T): T => structuredClone(snapshot(thing));

class SolidChat<UI extends UIMessage> extends AbstractChat<UI> {
  constructor({ messages = [], ...init }: ChatInit<UI>) {
    // Solid shows a write to a signal only after its flush, and the chat reads back what it just wrote, so the values
    // live in plain variables and the signals only tell readers they changed.
    const changed = { equals: false } as const;
    const [trackMessages, messagesChanged] = createSignal(undefined, changed);
    const [trackStatus, statusChanged] = createSignal(undefined, changed);
    const [trackError, errorChanged] = createSignal(undefined, changed);
    let list = messages;
    let status: ChatStatus = "ready";
    let error: Error | undefined;
    // Each write keeps every other message's object, so the view maps only the one that changed.
    const state: ChatState<UI> = {
      get status() {
        trackStatus();
        return status;
      },
      set status(next) {
        status = next;
        statusChanged(undefined);
      },
      get error() {
        trackError();
        return error;
      },
      set error(next) {
        error = next;
        errorChanged(undefined);
      },
      get messages() {
        trackMessages();
        return list;
      },
      set messages(next) {
        list = next;
        messagesChanged(undefined);
      },
      pushMessage(message) {
        state.messages = [...list, clone(message)];
      },
      popMessage() {
        state.messages = list.slice(0, -1);
      },
      replaceMessage(index, message) {
        state.messages = list.map((current, at) => (at === index ? clone(message) : current));
      },
      snapshot: clone,
    };
    super({ ...init, state });
  }
}

/**
 * Makes an AI SDK chat whose `messages`, `status` and `error` are reactive: read them in a memo or JSX and they update.
 * Takes `ChatInit`; without a `transport` it posts to `/api/chat`.
 */
export function createChat<UI extends UIMessage = UIMessage>(init: ChatInit<UI> = {}): AbstractChat<UI> {
  return new SolidChat(init);
}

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

const isRunning = (status: ChatStatus) => status === "submitted" || status === "streaming";

/** What `useChatView` returns: the chat as the components show it, read reactively, and its handlers. */
export interface ChatViewResult<UI extends UIMessage = UIMessage> extends Readonly<ChatViewState<UI>> {
  /** Stable for the chat's life; each reads the chat when called. */
  actions: ChatActions;
}

/**
 * Maps a reactive chat (`createChat`'s) for the components. Its fields are getters, so read them in JSX or a memo.
 * Every component given the same chat shares one view.
 */
export function useChatView<UI extends UIMessage>(
  chat: ChatLike<UI> | Accessor<ChatLike<UI>>,
  options?: ChatViewOptions<UI> | Accessor<ChatViewOptions<UI> | undefined>,
): ChatViewResult<UI> {
  const current = typeof chat === "function" ? chat : () => chat;
  const settings = typeof options === "function" ? options : () => options;
  // Lazy, so a component that reads only `status` or `running` (the composer) never maps the messages.
  const view = createMemo(() => viewOf(current(), settings()).read(current()), { lazy: true });
  const status = createMemo(() => current().status);
  const running = createMemo(() => isRunning(status()));
  const run = () => viewOf(current()).actions(current());
  const actions: ChatActions = {
    submit: (draft) => run().submit(draft),
    stop: () => run().stop(),
    retry: (messageId) => run().retry(messageId),
    approve: (approval, decision) => run().approve(approval, decision),
    deny: (approval, decision) => run().deny(approval, decision),
    alwaysAllow: (approval, decision) => run().alwaysAllow(approval, decision),
  };
  return {
    get messages() {
      return view().messages;
    },
    get status() {
      return status();
    },
    get running() {
      return running();
    },
    actions,
  };
}

export type ChatConversationProps<UI extends UIMessage = UIMessage> = Omit<
  ComponentProps<typeof Conversation>,
  // Every message renders, so the conversation isn't virtualized.
  "messageCount" | "children" | "virtualize" | "rowKey" | "estimateRowHeight" | "onRowsChange"
> & {
  /** `createChat()`'s chat, or any chat whose fields are reactive. */
  chat: ChatLike<UI>;
  /** How each tool shows, by name: its `heading`, or `hidden`. */
  tools?: ToolViews<UI>;
  /** Titles by tool name, as in 0.9. A tool's `heading` wins. */
  toolTitles?: ToolTitles;
  /** Always allow rules and request expiry, from `createApprovalRules`. A tool offers Always allow with `always`. */
  approvals?: ApprovalRules;
  /** Shown while there are no messages. */
  emptyTitle?: JSX.Element;
  emptyDescription?: JSX.Element;
};

/** The chat's messages in a Conversation, each a Message whose parts render through `ChatMessageParts`. */
export function ChatConversation<UI extends UIMessage>(props: ChatConversationProps<UI>) {
  const view = useChatView(
    () => props.chat,
    () => ({ tools: props.tools, toolTitles: props.toolTitles, approvals: props.approvals }),
  );
  const count = createMemo(() => view.messages.length);
  const title = createMemo(() => props.emptyTitle);
  const description = createMemo(() => props.emptyDescription);
  return (
    <Conversation
      messageCount={count()}
      {...omit(props, "chat", "tools", "toolTitles", "approvals", "emptyTitle", "emptyDescription")}
    >
      <ConversationViewport>
        <ConversationContent>
          {/* Earlier messages keep their objects, so a streamed chunk updates only the last row. */}
          <For each={view.messages} keyed={(message) => message.id}>
            {(message, index) => <ChatRow message={message()} index={index()} actions={view.actions} />}
          </For>
          <Show when={title() !== undefined || description() !== undefined}>
            <ConversationEmpty>
              <Show when={title() !== undefined}>
                <ConversationEmptyTitle>{title()}</ConversationEmptyTitle>
              </Show>
              <Show when={description() !== undefined}>
                <ConversationEmptyDescription>{description()}</ConversationEmptyDescription>
              </Show>
            </ConversationEmpty>
          </Show>
        </ConversationContent>
      </ConversationViewport>
      <ConversationJump />
    </Conversation>
  );
}

function ChatRow(props: { message: ChatViewMessage; index: number; actions: ChatActions }) {
  return (
    <ConversationRow value={props.message.id} index={props.index}>
      <Message
        aria-label={props.message.role === "user" ? "Your message" : "Assistant message"}
        messageRole={props.message.role}
        status={props.message.status}
        error={props.message.error?.message}
        onRetry={() => props.actions.retry(props.message.id)}
      >
        <MessageContent>
          <ChatMessageParts message={props.message} actions={props.actions} />
        </MessageContent>
        <MessageOutcome />
      </Message>
    </ConversationRow>
  );
}

export interface ChatMessagePartsProps<UI extends UIMessage = UIMessage> {
  /** A message from `useChatView(chat).messages`. */
  message: ChatViewMessage<UI>;
  /** `useChatView(chat).actions`, which a tool's approval calls. */
  actions: ChatActions;
}

const sameFiles = (a: AttachmentItem[], b: AttachmentItem[]) =>
  a.length === b.length &&
  a.every(
    (file, index) =>
      file.id === b[index]?.id &&
      file.name === b[index]?.name &&
      file.mediaType === b[index]?.mediaType &&
      file.url === b[index]?.url,
  );

const sameSources = (a: Source[], b: Source[]) =>
  a.length === b.length &&
  a.every(
    (source, index) =>
      source.id === b[index]?.id &&
      source.title === b[index]?.title &&
      source.url === b[index]?.url &&
      source.mediaType === b[index]?.mediaType,
  );

/**
 * One message's parts: text as Markdown, reasoning as Reasoning, each tool call as a Tool, its files as Attachments
 * before them and its sources as one Sources after them. Data parts render nothing.
 */
export function ChatMessageParts<UI extends UIMessage>(props: ChatMessagePartsProps<UI>) {
  const parts = createMemo(() => props.message.parts as ChatViewPart[]);
  const files = createMemo(
    () =>
      parts().flatMap((part) =>
        part.type === "file"
          ? [{ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url }]
          : [],
      ),
    { equals: sameFiles },
  );
  const sources = createMemo(() => parts().flatMap((part) => (part.type === "source" ? [part.source] : [])), {
    equals: sameSources,
  });
  return (
    <>
      <Show when={files().length > 0}>
        <Attachments aria-label="Files" items={files()} />
      </Show>
      <For each={parts()} keyed={(part) => part.id}>
        {(part) => <ChatPart part={part()} actions={props.actions} />}
      </For>
      <Show when={sources().length > 0}>
        <Sources sources={sources()} />
      </Show>
    </>
  );
}

type PartOf<Type extends ChatViewPart["type"]> = Extract<ChatViewPart, { type: Type }>;

function ChatPart(props: { part: ChatViewPart; actions: ChatActions }) {
  const of = <Type extends ChatViewPart["type"]>(type: Type) =>
    props.part.type === type ? (props.part as PartOf<Type>) : undefined;
  const tool = () => {
    const part = of("step");
    return part?.step.kind === "tool" ? part.step : undefined;
  };
  return (
    <Switch>
      <Match when={of("text")}>
        {(part) => <Markdown source={part().text} streaming={part().state === "streaming"} />}
      </Match>
      <Match when={of("reasoning")}>
        {(part) => (
          <Reasoning status={part().state === "streaming" ? "running" : "complete"} text={part().text} />
        )}
      </Match>
      <Match when={tool()}>
        {(step) => (
          <Tool
            call={step().call}
            error={step().error}
            onApprove={(decision) => {
              const approval = step().call.approval;
              return approval && props.actions.approve(approval, decision);
            }}
            onDeny={(decision) => {
              const approval = step().call.approval;
              return approval && props.actions.deny(approval, decision);
            }}
            onAlwaysAllow={
              step().alwaysScope
                ? (decision) => {
                    const approval = step().call.approval;
                    return approval && props.actions.alwaysAllow(approval, decision);
                  }
                : undefined
            }
            alwaysTarget={step().call.name}
            alwaysScope={step().alwaysScope}
          />
        )}
      </Match>
    </Switch>
  );
}

export type ChatComposerProps<UI extends UIMessage = UIMessage> = Omit<
  ComposerProps,
  "onSubmit" | "onStop" | "running"
> & {
  /** `createChat()`'s chat, or any chat whose fields are reactive. */
  chat: ChatLike<UI>;
  /** The default prompt's placeholder. */
  placeholder?: string;
};

/**
 * A Composer that sends to the chat and stops it. Without `children` it has attachments, a prompt, Attach, Send and
 * Stop; `children` replace them, as Composer's do.
 */
export function ChatComposer<UI extends UIMessage>(props: ChatComposerProps<UI>) {
  const view = useChatView(() => props.chat);
  return (
    <Composer
      running={view.running}
      onSubmit={view.actions.submit}
      onStop={view.actions.stop}
      {...omit(props, "chat", "placeholder", "children")}
    >
      {props.children ?? (
        <>
          <ComposerAttachments />
          <ComposerInput aria-label="Prompt" placeholder={props.placeholder} />
          <ComposerAttach />
          <ComposerSubmit />
          <ComposerStop />
        </>
      )}
    </Composer>
  );
}
