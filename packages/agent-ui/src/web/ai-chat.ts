import type { Source } from "@kind-ui/agent-ui";
import {
  type ChatLike,
  type ChatViewMessage,
  type ChatViewOptions,
  type ChatViewPart,
  createChatView,
} from "@kind-ui/agent-ui/adapters/ai-sdk";
import type { AttachmentItem } from "@kind-ui/agent-ui/core";
import { AbstractChat, type ChatInit, type ChatState, type ChatStatus, type UIMessage } from "ai";
import { defineAttachments, type KindAttachmentsElement } from "./attachments.js";
import { defineComposer, type KindComposerElement } from "./composer.js";
import type { KindConversationElement } from "./conversation.js";
import { defineMarkdown } from "./markdown.js";
import { defineMessage } from "./message.js";
import { defineReasoning } from "./reasoning.js";
import { defineSources } from "./sources.js";
import { defineTool, type KindToolEvents } from "./tool.js";

/** An AI SDK chat that tells its listeners when its messages, status or error change. */
export interface Chat<UI extends UIMessage = UIMessage> extends AbstractChat<UI> {
  /** Calls `listener` after every change. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
}

class SubscribableChat<UI extends UIMessage> extends AbstractChat<UI> implements Chat<UI> {
  readonly #listeners: Set<() => void>;

  constructor({ messages = [], ...init }: ChatInit<UI>) {
    const listeners = new Set<() => void>();
    const notify = () => {
      for (const listener of listeners) listener();
    };
    let list = messages;
    let status: ChatStatus = "ready";
    let error: Error | undefined;
    // Each write keeps every other message's object, so the view maps only the one that changed.
    const state: ChatState<UI> = {
      get status() {
        return status;
      },
      set status(next) {
        status = next;
        notify();
      },
      get error() {
        return error;
      },
      set error(next) {
        error = next;
        notify();
      },
      get messages() {
        return list;
      },
      set messages(next) {
        list = next;
        notify();
      },
      pushMessage(message) {
        state.messages = [...list, structuredClone(message)];
      },
      popMessage() {
        state.messages = list.slice(0, -1);
      },
      replaceMessage(index, message) {
        state.messages = list.map((current, at) => (at === index ? structuredClone(message) : current));
      },
      snapshot: (thing) => structuredClone(thing),
    };
    super({ ...init, state });
    this.#listeners = listeners;
  }

  subscribe(listener: () => void) {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
}

/** Makes an AI SDK chat for Web Components, which `bindChat` follows through `subscribe`. Takes `ChatInit`. */
export function createChat<UI extends UIMessage = UIMessage>(init: ChatInit<UI> = {}): Chat<UI> {
  return new SubscribableChat(init);
}

export interface BindChatOptions<UI extends UIMessage = UIMessage> extends ChatViewOptions<UI> {
  /** A `kind-conversation` holding a `kind-conversation-content`, where each message gets a row. */
  conversation: KindConversationElement;
  /** A `kind-composer` that sends to the chat and stops it. */
  composer?: KindComposerElement;
}

/** What `bindChat` returns. */
export interface ChatBinding {
  /** Draws the chat as it is now. Call it on every change of a chat without `subscribe`. */
  update(): void;
  /** Stops following the chat, removes the rows it drew and gives the composer back, so another chat can bind. */
  destroy(): void;
}

type Row = {
  row: HTMLElementTagNameMap["kind-conversation-row"];
  message: HTMLElementTagNameMap["kind-message"];
  content: HTMLElement;
  parts: Map<string, HTMLElement>;
  files?: AttachmentItem[];
  sources?: Source[];
  index?: number;
  drawn?: ChatViewMessage;
};

// The streaming message is mapped afresh on every chunk, so its files and sources are compared by content.
const same = <T>(a: readonly T[] | undefined, b: readonly T[], keys: readonly (keyof T)[]) =>
  a?.length === b.length && a.every((each, index) => keys.every((key) => each[key] === b[index]?.[key]));

/**
 * Draws an AI SDK chat into a `kind-conversation` and wires a `kind-composer` to it: each message is a row with a
 * Message whose parts are Markdown, Reasoning, Tool, Sources and Attachments elements, and Send, Stop, Retry, Approve
 * and Deny reach the chat. A chat with `subscribe` (`createChat`'s) is followed; call `update()` for any other.
 */
export function bindChat<UI extends UIMessage>(
  chat: ChatLike<UI> & { subscribe?(listener: () => void): () => void },
  { conversation, composer, ...options }: BindChatOptions<UI>,
): ChatBinding {
  defineMessage();
  defineMarkdown();
  defineReasoning();
  defineTool();
  defineSources();
  defineAttachments();
  defineComposer();
  const view = createChatView(options);
  const actions = view.actions(chat);
  const content = conversation.querySelector("kind-conversation-content") as HTMLElement;
  const rows = new Map<string, Row>();
  const approvals = new WeakMap<Element, ChatViewPart & { type: "step" }>();
  const controller = new AbortController();
  const { signal } = controller;

  const decide =
    (tool: Element, choice: "approve" | "deny" | "alwaysAllow") => (event: KindToolEvents["approve"]) => {
      const step = approvals.get(tool)?.step;
      const approval = step?.kind === "tool" ? step.call.approval : undefined;
      if (approval) event.detail.waitUntil(actions[choice](approval, event.detail.value));
    };

  const element = <Tag extends keyof HTMLElementTagNameMap>(
    entry: Row,
    id: string,
    tag: Tag,
    create?: (element: HTMLElementTagNameMap[Tag]) => void,
  ) => {
    let found = entry.parts.get(id) as HTMLElementTagNameMap[Tag] | undefined;
    if (!found) {
      found = document.createElement(tag);
      create?.(found);
      entry.parts.set(id, found);
    }
    return found;
  };

  const drawParts = (entry: Row, message: ChatViewMessage<UI>) => {
    const parts = message.parts as ChatViewPart[];
    const order: HTMLElement[] = [];
    const files: AttachmentItem[] = [];
    const sources: Source[] = [];
    for (const part of parts) {
      if (part.type === "file")
        files.push({ id: part.id, name: part.name, mediaType: part.mediaType, url: part.url });
      if (part.type === "source") sources.push(part.source);
    }
    if (files.length > 0) {
      const attachments = element(entry, "files", "kind-attachments", (attachments) => {
        attachments.ariaLabel = "Files";
      }) as KindAttachmentsElement;
      if (!same(entry.files, files, ["id", "name", "mediaType", "url"]))
        attachments.items = entry.files = files;
      order.push(attachments);
    }
    for (const part of parts) {
      if (part.type === "text") {
        const markdown = element(entry, part.id, "kind-markdown");
        if (markdown.source !== part.text) markdown.source = part.text;
        markdown.streaming = part.state === "streaming";
        order.push(markdown);
      } else if (part.type === "reasoning") {
        const reasoning = element(entry, part.id, "kind-reasoning");
        reasoning.status = part.state === "streaming" ? "running" : "complete";
        if (reasoning.text !== part.text) reasoning.text = part.text;
        order.push(reasoning);
      } else if (part.type === "step" && part.step.kind === "tool") {
        const tool = element(entry, part.id, "kind-tool", (tool) => {
          tool.canApprove = tool.canDeny = true;
          tool.addEventListener("approve", decide(tool, "approve"), { signal });
          tool.addEventListener("deny", decide(tool, "deny"), { signal });
          tool.addEventListener("alwaysallow", decide(tool, "alwaysAllow"), { signal });
        });
        approvals.set(tool, part);
        tool.canAlwaysAllow = Boolean(part.step.alwaysScope);
        tool.alwaysTarget = part.step.call.name;
        tool.alwaysScope = part.step.alwaysScope;
        tool.call = part.step.call;
        tool.error = part.step.error;
        order.push(tool);
      }
    }
    if (sources.length > 0) {
      const list = element(entry, "sources", "kind-sources");
      if (!same(entry.sources, sources, ["id", "title", "url", "mediaType"]))
        list.sources = entry.sources = sources;
      order.push(list);
    }
    for (const [id, child] of entry.parts) {
      if (!order.includes(child)) {
        child.remove();
        entry.parts.delete(id);
      }
    }
    order.forEach((child, index) => {
      if (entry.content.children[index] !== child)
        entry.content.insertBefore(child, entry.content.children[index] ?? null);
    });
  };

  let count: number | undefined;
  let wasRunning: boolean | undefined;
  let destroyed = false;
  const update = () => {
    if (destroyed) return;
    const { messages, running } = view.read(chat);
    // Dropped rows leave first, so placing the rest never moves (and blurs) one.
    const ids = new Set(messages.map((message) => message.id));
    for (const [id, { row }] of rows) {
      if (!ids.has(id)) {
        row.remove();
        rows.delete(id);
      }
    }
    messages.forEach((message, index) => {
      let entry = rows.get(message.id);
      if (!entry) {
        const row = document.createElement("kind-conversation-row");
        const element = document.createElement("kind-message");
        const body = document.createElement("kind-message-content");
        row.value = message.id;
        element.messageRole = message.role;
        element.ariaLabel = message.role === "user" ? "Your message" : "Assistant message";
        element.canRetry = true;
        element.addEventListener("retry", (event) => event.detail.waitUntil(actions.retry(message.id)), {
          signal,
        });
        element.append(body, document.createElement("kind-message-outcome"));
        row.append(element);
        entry = { row, message: element, content: body, parts: new Map() };
        rows.set(message.id, entry);
      }
      // Read nothing back from the elements, so a chunk re-reads only the last row's parts.
      if (entry.index !== index) entry.row.index = entry.index = index;
      if (content.children[index] !== entry.row)
        content.insertBefore(
          entry.row,
          content.children[index] ?? content.querySelector(":scope > kind-conversation-empty"),
        );
      // Earlier messages keep their objects, so a streamed chunk draws only the last row.
      if (entry.drawn === message) return;
      entry.drawn = message;
      entry.message.status = message.status;
      entry.message.error = message.error?.message;
      drawParts(entry, message);
    });
    if (count !== messages.length) conversation.messageCount = count = messages.length;
    if (composer && wasRunning !== running) composer.running = wasRunning = running;
  };

  const canStop = composer?.canStop;
  if (composer) {
    composer.canStop = true;
    composer.addEventListener(
      "composersubmit",
      (event) => event.detail.waitUntil(actions.submit(event.detail.value)),
      { signal },
    );
    composer.addEventListener("stop", () => void actions.stop(), { signal });
  }

  // Many writes land per chunk (the message, then the status); draw once after them.
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      update();
    });
  };
  const unsubscribe = chat.subscribe?.(schedule);
  update();

  return {
    update,
    destroy() {
      destroyed = true;
      unsubscribe?.();
      controller.abort();
      for (const { row } of rows.values()) row.remove();
      rows.clear();
      conversation.messageCount = 0;
      if (composer) {
        composer.running = false;
        composer.canStop = Boolean(canStop);
      }
    },
  };
}
