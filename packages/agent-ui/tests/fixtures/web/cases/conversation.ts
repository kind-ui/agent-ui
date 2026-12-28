import {
  type ConversationStatus,
  type ConversationVisibleRange,
  createFollowController,
} from "@kind-ui/agent-ui/core";
import type { VirtualItem } from "@ui-sdk/core";
import { defineConversation, type KindConversationElement } from "../../../../src/web/conversation.js";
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

const bubble = "ms-auto w-fit max-w-[80%] rounded-2xl bg-[var(--kind-color-hover)] px-3.5 py-2";

function row(serial: number, index: number, prefix = "m"): HTMLElement {
  const el = document.createElement("kind-conversation-row");
  el.setAttribute("value", `${prefix}${serial}`);
  el.setAttribute("index", String(index));
  const text = document.createElement("p");
  text.dataset.message = `${prefix}${serial}`;
  if (serial % 2 === 0) text.className = bubble;
  text.textContent = lines[serial % lines.length] as string;
  el.append(text);
  return el;
}

function chat(root: HTMLElement, count: number, virtualize = false, turns = false, navigation = false) {
  defineConversation();
  root.innerHTML = `
    <kind-conversation aria-label="Conversation" message-count="${count}"${virtualize ? " virtualize" : ""}
      class="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]">
      <kind-conversation-viewport>
        <kind-conversation-content></kind-conversation-content>
      </kind-conversation-viewport>
      <kind-conversation-jump><button hidden></button></kind-conversation-jump>
      ${turns && virtualize ? "<kind-conversation-marks></kind-conversation-marks>" : ""}
    </kind-conversation>`;
  const conversation = root.querySelector("kind-conversation") as KindConversationElement;
  const content = root.querySelector("kind-conversation-content") as HTMLElement;
  // Serials are indexes until older messages are added above, which this page doesn't do with `turns`.
  if (turns) (conversation as KindConversationElement).turnStart = (index) => index % 2 === 0;
  if (turns && virtualize) {
    (conversation as KindConversationElement).turnMarks = [0, 500, 998];
    (conversation as KindConversationElement).turnPreview = turnPreviewFixture;
  }
  const rows = () => [...content.querySelectorAll("kind-conversation-row")];
  let total = count;
  let older = 0;
  let range: ConversationVisibleRange | null = null;
  if (navigation) {
    conversation.rowKey = (index) => `m${index}`;
    conversation.addEventListener("visiblerangechange", (event) => {
      range = event.detail.value;
    });
    conversation.trackVisibleRange = true;
  }
  const setCount = (next: number) => {
    total = next;
    conversation.setAttribute("message-count", String(next));
  };

  if (virtualize) {
    const rendered = new Map<number, HTMLElement>();
    const render = (items: readonly VirtualItem[]) => {
      const keep = new Set(items.map((item) => item.index));
      for (const [index, el] of rendered) {
        if (keep.has(index)) continue;
        el.remove();
        rendered.delete(index);
      }
      let next: HTMLElement | null = null;
      for (const { index } of [...items].reverse()) {
        let el = rendered.get(index);
        if (!el) {
          el = row(index, index);
          rendered.set(index, el);
          content.insertBefore(el, next);
        }
        next = el;
      }
    };
    conversation.addEventListener("rowschange", (event) =>
      render((event as CustomEvent<{ value: readonly VirtualItem[] }>).detail.value),
    );
    render(conversation.api.getRows());
  } else {
    content.append(...Array.from({ length: count }, (_, i) => row(i, i)));
    const empty = document.createElement("kind-conversation-empty");
    empty.hidden = count > 0;
    empty.textContent = "No messages yet.";
    content.append(empty);
  }

  Object.assign(window, {
    kindConversation: {
      append: (n = 1) => {
        for (let i = 0; i < n; i++)
          content.querySelector("kind-conversation-empty")?.before(row(total + i, total + i));
        setCount(total + n);
      },
      prepend: (n = 1) => {
        conversation.api.prepend();
        content.prepend(...Array.from({ length: n }, (_, i) => row(older + i, i, "o")));
        older += n;
        for (const [index, el] of rows().entries()) el.setAttribute("index", String(index));
        setCount(total + n);
      },
      stream: (chunk: string) => {
        (rows().at(-1)?.querySelector("p")?.firstChild as Text | undefined)?.appendData(chunk);
      },
      remove: (n = 1) => {
        for (const el of rows().slice(-n)) el.remove();
        setCount(total - n);
      },
      visibleRange: () => range,
    },
  });
}

// A virtualized conversation that loads older messages, two pages, as the reader nears the top. A row is kept by its
// index and message: a row binds its index once, so a page added above makes new rows for the messages that stay.
function earlier(root: HTMLElement) {
  defineConversation();
  root.innerHTML = `
    <kind-conversation aria-label="Conversation" message-count="40" virtualize can-load-earlier
      class="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]">
      <kind-conversation-viewport>
        <kind-conversation-content><kind-conversation-earlier></kind-conversation-earlier></kind-conversation-content>
      </kind-conversation-viewport>
      <kind-conversation-jump><button hidden></button></kind-conversation-jump>
    </kind-conversation>`;
  const conversation = root.querySelector("kind-conversation") as KindConversationElement;
  const content = root.querySelector("kind-conversation-content") as HTMLElement;
  let list = Array.from({ length: 40 }, (_, serial) => ({ serial, prefix: "m" }));
  let older = 0;
  conversation.rowKey = (index) => {
    const message = list[index];
    return message ? `${message.prefix}${message.serial}` : String(index);
  };
  const rendered = new Map<string, HTMLElement>();
  const render = (items: readonly VirtualItem[]) => {
    const keep = new Set<string>();
    for (const item of items) {
      const message = list[item.index];
      if (!message) continue;
      const key = `${item.index}:${message.prefix}${message.serial}`;
      keep.add(key);
      if (!rendered.has(key)) {
        const el = row(message.serial, item.index, message.prefix);
        rendered.set(key, el);
        content.append(el);
      }
    }
    for (const [key, el] of rendered)
      if (!keep.has(key)) {
        el.remove();
        rendered.delete(key);
      }
  };
  const pager = earlierPager(
    (n) => {
      list = [...Array.from({ length: n }, (_, i) => ({ serial: older + i, prefix: "o" })), ...list];
      older += n;
      conversation.messageCount = list.length;
    },
    () => (conversation.hasEarlier = false),
    () => {
      list = [...list, { serial: list.length, prefix: "n" }];
      conversation.messageCount = list.length;
    },
  );
  conversation.addEventListener("loadearlier", (event) => event.detail.waitUntil(pager.load()));
  conversation.addEventListener("rowschange", (event) => render(event.detail.value));
  render(conversation.api.getRows());
  Object.assign(window, { kindEarlier: pager.handle });
}

// Two threads in one virtualized conversation, switched by `position-key`, each keeping its place in
// `restorePositions`.
function restore(root: HTMLElement, count: number) {
  defineConversation();
  root.innerHTML = `
    <kind-conversation aria-label="Conversation" message-count="${count}" virtualize position-key="a"
      class="m-4 h-[28rem] w-[32rem] rounded-xl border border-[var(--kind-color-border)]">
      <kind-conversation-viewport>
        <kind-conversation-content></kind-conversation-content>
      </kind-conversation-viewport>
      <kind-conversation-jump><button hidden></button></kind-conversation-jump>
    </kind-conversation>`;
  const conversation = root.querySelector("kind-conversation") as KindConversationElement;
  const content = root.querySelector("kind-conversation-content") as HTMLElement;
  let thread: "a" | "b" = "a";
  let last = count - 1;
  conversation.positions = restorePositions;
  conversation.rowKey = (index) => `${thread}${index}`;
  // Rows that stay are never moved, since moving the focused row would blur it.
  const rendered = new Map<number, HTMLElement>();
  const render = (items: readonly VirtualItem[]) => {
    const keep = new Set(items.map((item) => item.index));
    for (const [index, el] of rendered)
      if (!keep.has(index)) {
        el.remove();
        rendered.delete(index);
      }
    let next: Element | null = null;
    for (const item of [...items].reverse()) {
      let el = rendered.get(item.index);
      if (!el) {
        el = row(item.index, item.index, thread);
        rendered.set(item.index, el);
        content.insertBefore(el, next);
      }
      next = el;
    }
  };
  conversation.addEventListener("rowschange", (event) => render(event.detail.value));
  render(conversation.api.getRows());
  const kindRestore: ConversationRestore = {
    show: (next) => {
      thread = next;
      for (const el of rendered.values()) el.remove();
      rendered.clear();
      conversation.setAttribute("position-key", next);
    },
    remount: () => {
      conversation.remove();
      return new Promise<void>((resolve) =>
        requestAnimationFrame(() => {
          root.append(conversation);
          resolve();
        }),
      );
    },
    // Each attribute is its own options change, so this one loads through `status` rather than an empty count.
    showLate: (next) => {
      conversation.setAttribute("status", "loading");
      kindRestore.show(next);
      conversation.removeAttribute("status");
    },
    position: () => conversation.api.position(),
    restore: (position) => conversation.api.restore(position),
  };
  Object.assign(window, {
    kindRestore,
    kindConversation: {
      append: (n = 1) => {
        last += n;
        conversation.setAttribute("message-count", String(last + 1));
      },
      stream: (chunk: string) => {
        (rendered.get(last)?.querySelector("p")?.firstChild as Text | undefined)?.appendData(chunk);
      },
    },
  });
}

function states(root: HTMLElement, initial: ConversationStatus, canRetry = true, params?: URLSearchParams) {
  defineConversation();
  const overrides = params?.has("overrides");
  const fallback = params?.has("fallback");
  root.innerHTML = `
    ${fallback ? '<button type="button">Composer</button>' : ""}
    <kind-conversation aria-label="Conversation" message-count="0" status="${initial}"${canRetry ? " can-retry" : ""}${overrides ? ' role="region" aria-live="off"' : ""}
      class="m-4 h-[28rem] w-[32rem] max-w-[calc(100%-2rem)] rounded-xl border border-[var(--kind-color-border)]">
      <kind-conversation-viewport${overrides ? ' tabindex="-1"' : ""}>
        <kind-conversation-content>
          <kind-conversation-skeleton hidden></kind-conversation-skeleton>
          <kind-conversation-loading hidden></kind-conversation-loading>
          <kind-conversation-error hidden></kind-conversation-error>
          <kind-conversation-empty hidden>
            <kind-conversation-empty-title>What can I help with?</kind-conversation-empty-title>
            <kind-conversation-empty-description>Ask about your code, your docs or your last deploy.</kind-conversation-empty-description>
          </kind-conversation-empty>
        </kind-conversation-content>
      </kind-conversation-viewport>
      <kind-conversation-jump><button hidden></button></kind-conversation-jump>
    </kind-conversation>`;
  const conversation = root.querySelector("kind-conversation") as KindConversationElement;
  if (fallback) conversation.focusFallback = root.querySelector("button") ?? undefined;
  const content = root.querySelector("kind-conversation-content") as HTMLElement;
  const retry = retryRecorder();
  conversation.addEventListener("retry", (event) =>
    event.detail.waitUntil(retry.onRetry(event.detail) as Promise<unknown>),
  );
  const kindConversationStates: ConversationStates = {
    set: (status, count = 0, error) => {
      for (const el of content.querySelectorAll("kind-conversation-row")) el.remove();
      content.prepend(...Array.from({ length: count }, (_, i) => row(i, i)));
      conversation.setAttribute("message-count", String(count));
      if (error === undefined) conversation.removeAttribute("error");
      else conversation.setAttribute("error", error);
      conversation.setAttribute("status", status);
    },
    resolveRetry: retry.resolveRetry,
    rejectRetry: retry.rejectRetry,
    retries: retry.retries,
  };
  Object.assign(window, { kindConversationStates });
}

function hostScroller(root: HTMLElement) {
  defineConversation();
  root.innerHTML = `<div data-host-scroller class="h-32 overflow-auto" tabindex="-1"></div>
    <kind-follow-jump><button hidden></button></kind-follow-jump>
    <kind-follow-minimap class="h-32"></kind-follow-minimap>
    <button type="button" data-append>Append</button>
    <button type="button" data-disconnect>Disconnect</button>`;
  const scroller = root.querySelector<HTMLElement>("[data-host-scroller]");
  const jump = root.querySelector("kind-follow-jump");
  const minimap = root.querySelector("kind-follow-minimap");
  const append = root.querySelector("[data-append]");
  const detach = root.querySelector("[data-disconnect]");
  if (!scroller || !jump || !minimap || !append || !detach)
    throw new Error("Missing host scroller fixture parts");
  const follow = createFollowController({
    initialCount: 10,
    scrollToIndex: (index, { behavior }) => scroller.scrollTo({ top: index * 24, behavior }),
  });
  const add = () => {
    const message = document.createElement("p");
    message.className = "h-6";
    message.textContent = `Message ${scroller.children.length + 1}`;
    scroller.append(message);
  };
  for (let index = 0; index < 10; index++) add();
  const disconnect = follow.connect(scroller);
  jump.followController = follow;
  minimap.followController = follow;
  minimap.turns = [
    { index: 0, offset: 0, preview: { title: "First turn", excerpt: "Opening reply" } },
    { index: 2, offset: 48, preview: { title: "Next turn" } },
  ];
  append.addEventListener("click", () => {
    add();
    follow.update(scroller.children.length);
  });
  window.addEventListener("pagehide", disconnect, { once: true });
  detach.addEventListener("click", disconnect);
}

export const cases = {
  "host-scroller": hostScroller,
  chat: (root: HTMLElement) => chat(root, 31),
  empty: (root: HTMLElement) => chat(root, 0),
  "chat-10": (root: HTMLElement) => chat(root, 10),
  "chat-500": (root: HTMLElement) => chat(root, 500),
  virtual: (root: HTMLElement) => chat(root, 1000, true),
  navigation: (root: HTMLElement) => chat(root, 1000, true, false, true),
  turns: (root: HTMLElement) => chat(root, 32, false, true),
  "turns-virtual": (root: HTMLElement) => chat(root, 1000, true, true),
  remount: (root: HTMLElement) => {
    chat(root, 31);
    Object.assign(window, {
      kindRemount: () => (root.firstElementChild ? root.replaceChildren() : chat(root, 31)),
    });
  },
  restore: (root: HTMLElement, params: URLSearchParams) => restore(root, restoreRows(params)),
  earlier: (root: HTMLElement) => earlier(root),
  loading: (root: HTMLElement) => states(root, "loading"),
  error: (root: HTMLElement, params: URLSearchParams) => states(root, "error", true, params),
  "error-plain": (root: HTMLElement) => states(root, "error", false),
  welcome: (root: HTMLElement) => states(root, "ready"),
};
