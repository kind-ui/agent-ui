import { defineComposer } from "../../../../src/web/composer.js";
import { defineConversation } from "../../../../src/web/conversation.js";
import { defineInternalAvatar } from "../../../../src/web/internal/avatar.js";
import { defineInternalToolbar } from "../../../../src/web/internal/toolbar.js";
import { defineMarkdown } from "../../../../src/web/markdown.js";
import {
  defineMessage,
  type KindMessageElement,
  type KindMessageEvents,
} from "../../../../src/web/message.js";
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

function define() {
  defineMessage();
  defineMarkdown();
  defineInternalToolbar();
  defineInternalAvatar();
  Object.assign(window, { kindMessage: { calls } });
}

const button = (slot: string, label: string) =>
  `<kind-message-${slot}><ui-toolbar-button><button aria-label="${label}"></button></ui-toolbar-button></kind-message-${slot}>`;

const actions = (more = "") => `
  <kind-internal-toolbar><ui-toolbar aria-label="Message actions">${button("copy", "Copy")}${more}</ui-toolbar></kind-internal-toolbar>`;

const user = `
  <kind-message aria-label="User message" message-role="user" can-edit>
    <kind-message-content></kind-message-content>
    <kind-message-editor><textarea hidden></textarea></kind-message-editor>
    <kind-message-toolbar>${actions(button("edit", "Edit"))}</kind-message-toolbar>
  </kind-message>`;

const assistant = (branches: boolean) => `
  <kind-message aria-label="Assistant message" message-role="assistant"${branches ? ` branch-count="${replies.length}"` : ""}>
    <kind-message-avatar>
      <kind-internal-avatar><ui-avatar><ui-avatar-fallback>AI</ui-avatar-fallback></ui-avatar></kind-internal-avatar>
    </kind-message-avatar>
    <kind-message-content><kind-markdown></kind-markdown></kind-message-content>
    <kind-message-toolbar>
      <kind-message-branch hidden>
        <kind-message-branch-previous><button></button></kind-message-branch-previous>
        <kind-message-branch-label></kind-message-branch-label>
        <kind-message-branch-next><button></button></kind-message-branch-next>
      </kind-message-branch>
      ${actions(button("regenerate", "Regenerate"))}
    </kind-message-toolbar>
  </kind-message>`;

const withOptions = `
  <kind-message aria-label="Assistant message" can-regenerate text="${replies[0]}">
    <kind-message-content>${replies[0]}</kind-message-content>
    <kind-message-toolbar>${actions(`
      <kind-message-regenerate><kind-internal-menu><ui-menu>
        <kind-message-regenerate-trigger><ui-toolbar-button><ui-menu-trigger><button aria-label="Regenerate"></button></ui-menu-trigger></ui-toolbar-button></kind-message-regenerate-trigger>
        <kind-message-regenerate-content><ui-menu-content side-offset="6" align="start" data-agent-hidden></ui-menu-content></kind-message-regenerate-content>
      </ui-menu></kind-internal-menu></kind-message-regenerate>`)}
    </kind-message-toolbar>
  </kind-message>`;

// Copy writes the plain text, More the Markdown; its actions show only on hover.
function moreCase(root: HTMLElement) {
  define();
  root.innerHTML = `<div class="m-4 w-[36rem]">
    <kind-message aria-label="Assistant message" text="Retry with backoff." markdown="Retry with **backoff**." actions-visibility="hover" can-download-chat>
      <kind-message-content><kind-markdown source="Retry with **backoff**."></kind-markdown></kind-message-content>
      <kind-message-toolbar>${actions(`
        <kind-message-more><kind-internal-menu><ui-menu>
          <kind-message-more-trigger><ui-toolbar-button><ui-menu-trigger><button aria-label="More actions"></button></ui-menu-trigger></ui-toolbar-button></kind-message-more-trigger>
          <kind-message-more-content><ui-menu-content side-offset="6" align="start" data-agent-hidden></ui-menu-content></kind-message-more-content>
        </ui-menu></kind-internal-menu></kind-message-more>`)}
      </kind-message-toolbar>
    </kind-message></div>`;
  root.querySelector("kind-message")?.addEventListener("downloadchat", () => calls.push("download-chat"));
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

function readAloudCase(root: HTMLElement) {
  define();
  Object.assign(window, { kindSpeech: { reads } });
  root.innerHTML = replies
    .slice(0, 2)
    .map(
      (reply) => `
    <kind-message aria-label="Assistant message" text="${reply}">
      <kind-message-content>${reply}</kind-message-content>
      <kind-message-toolbar>${actions("<kind-message-read-aloud></kind-message-read-aloud>")}</kind-message-toolbar>
    </kind-message>`,
    )
    .join("");
  for (const el of root.querySelectorAll("kind-message")) el.speech = speech;
}

const optionsCase =
  (refusing: boolean, empty = false) =>
  (root: HTMLElement) => {
    define();
    root.innerHTML = `<div class="m-4 w-[36rem]">${withOptions}</div>`;
    const el = root.querySelector("kind-message");
    if (!el) return;
    el.regenerateOptions = empty ? [] : regenerateOptions;
    Object.assign(window, {
      kindRegenerate: { status: (value: string) => el.setAttribute("status", value) },
    });
    el.addEventListener("regenerate", (event) => {
      const { optionId, reason, source } = event.detail;
      calls.push(`regenerate:${optionId ?? ""}:${reason}:${source}`);
      if (refusing) event.preventDefault();
    });
  };

function wireUser(el: HTMLElement) {
  const content = el.querySelector("kind-message-content") as HTMLElement;
  const show = (text: string) => {
    el.setAttribute("text", text);
    content.textContent = text;
  };
  show(question);
  el.addEventListener("edit", (event) => {
    const text = (event as CustomEvent<{ value: string }>).detail.value;
    calls.push(`edit:${text}`);
    show(text);
  });
}

function wireAssistant(el: HTMLElement & { canRegenerate?: boolean }, callbacks: boolean) {
  const markdown = el.querySelector("kind-markdown") as HTMLElement;
  const show = (index: number) => {
    const text = replies[index] as string;
    el.setAttribute("text", text);
    el.setAttribute("branch-index", String(index));
    markdown.setAttribute("source", text);
  };
  show(0);
  if (!callbacks) return;
  el.addEventListener("branchchange", (event) =>
    show((event as CustomEvent<{ value: number }>).detail.value),
  );
  el.addEventListener("messagecopy", (event) =>
    calls.push(`copy:${(event as CustomEvent<{ value: string }>).detail.value}`),
  );
  el.canRegenerate = true;
  el.addEventListener("regenerate", () => calls.push("regenerate"));
}

const authorCase = (clock: boolean) => (root: HTMLElement) => {
  define();
  root.innerHTML = `<div class="m-4 flex w-[36rem] flex-col gap-2">${authored
    .map(
      ({ id, text, createdAt, durationSeconds, continued }) => `
      <kind-message id="${id}" aria-label="Message ${id}" text="${text}" created-at="${createdAt}"
        ${clock ? "" : `now="${timing.now}" `}time-zone="${timing.timeZone}"${durationSeconds ? ` duration-seconds="${durationSeconds}"` : ""}${continued ? " continued" : ""}>
        <kind-message-avatar></kind-message-avatar>
        <kind-message-header></kind-message-header>
        <kind-message-content>${text}</kind-message-content>
      </kind-message>`,
    )
    .join("")}</div>`;
  for (const el of root.querySelectorAll("kind-message")) el.author = author;
};

function outcomesCase(root: HTMLElement) {
  define();
  const rows = [
    { id: "stopped", label: "Stopped answer", status: "streaming", attrs: "can-continue" },
    { id: "failed", label: "Failed answer", status: "streaming", attrs: `can-retry error="${outcomeError}"` },
    { id: "earlier", label: "Earlier answer", status: "error", attrs: "can-retry" },
  ];
  root.innerHTML = `<div class="m-4 flex w-[36rem] flex-col gap-6">${rows
    .map(
      ({ id, label, status, attrs }) => `
      <kind-message id="${id}" aria-label="${label}" status="${status}" text="${outcomeText}" ${attrs}>
        <kind-message-content>${outcomeText}</kind-message-content>
        <kind-message-outcome></kind-message-outcome>
      </kind-message>`,
    )
    .join("")}<input aria-label="Reply" class="w-full"></div>`;
  const deferred: { resolve(): void; reject(): void }[] = [];
  for (const el of root.querySelectorAll("kind-message"))
    for (const name of ["retry", "continue"] as const)
      el.addEventListener(name, (event) => {
        const { reason, source, waitUntil } = (event as KindMessageEvents[typeof name]).detail;
        calls.push(`${name}:${reason}:${source}`);
        waitUntil(new Promise<void>((resolve, reject) => deferred.push({ resolve, reject })));
      });
  Object.assign(window, {
    kindOutcome: {
      calls,
      status: (id: string, value: string) => root.querySelector(`#${id}`)?.setAttribute("status", value),
      settle: (ok: boolean) => deferred.shift()?.[ok ? "resolve" : "reject"](),
    },
  });
}

function deliveryCase(root: HTMLElement) {
  define();
  defineComposer();
  const user = (id: string, text: string, label: string, state: string) => `
    <kind-message id="${id}" aria-label="${label}" message-role="user" delivery="${state}" text="${text}" can-withdraw can-resend>
      <kind-message-content>${text}</kind-message-content>
      <kind-message-delivery></kind-message-delivery>
    </kind-message>`;
  root.innerHTML = `<div class="m-4 flex w-[36rem] flex-col gap-6">
    <kind-message aria-label="Assistant message"><kind-message-content>${delivery.answer}</kind-message-content></kind-message>
    ${user("steering", delivery.steering, "Steering message", "steering")}
    ${user("queued", delivery.queued, "Queued message", "queued")}
    ${user("not-sent", delivery.notSent, "Unsent message", "not-sent")}
    <kind-message id="retrying" aria-label="Retrying answer" status="streaming" text="${delivery.retrying}" can-retry-now can-cancel-retry can-retry>
      <kind-message-content>${delivery.retrying}</kind-message-content>
      <kind-message-retrying></kind-message-retrying>
      <kind-message-outcome></kind-message-outcome>
    </kind-message>
    <kind-composer>
      <form aria-label="Message">
        <ui-file-input>
          <ui-file-input-dropzone>
            <kind-composer-input>
              <ui-token-input><ui-token-input-editor aria-label="Prompt"></ui-token-input-editor></ui-token-input>
            </kind-composer-input>
            <kind-composer-submit><button></button></kind-composer-submit>
            <kind-composer-stop><button></button></kind-composer-stop>
          </ui-file-input-dropzone>
        </ui-file-input>
      </form>
    </kind-composer>
  </div>`;
  const retrying = root.querySelector<KindMessageElement>("#retrying");
  if (retrying) retrying.retry = delivery.retry;
  const deferred: { resolve(): void; reject(): void }[] = [];
  const names = ["withdraw", "resend", "retrynow", "cancelretry", "retry"] as const;
  for (const el of root.querySelectorAll("kind-message"))
    for (const name of names)
      el.addEventListener(name, (event) => {
        const { reason, source, waitUntil } = (event as KindMessageEvents[typeof name]).detail;
        const call = name === "retrynow" ? "retry-now" : name === "cancelretry" ? "cancel-retry" : name;
        calls.push(`${call}:${reason}:${source}`);
        waitUntil(new Promise<void>((resolve, reject) => deferred.push({ resolve, reject })));
      });
  Object.assign(window, {
    kindDelivery: {
      calls,
      set: (id: string, row: { delivery?: string; retry?: KindMessageElement["retry"]; status?: string }) => {
        const el = root.querySelector<KindMessageElement>(`#${id}`);
        if (!el) return;
        el.retry = row.retry;
        for (const name of ["delivery", "status"] as const) {
          const value = row[name];
          if (value === undefined) el.removeAttribute(name);
          else el.setAttribute(name, value);
        }
      },
      remove: (id: string) => root.querySelector(`#${id}`)?.remove(),
      settle: (ok: boolean) => deferred.shift()?.[ok ? "resolve" : "reject"](),
    },
  });
}

export const cases = {
  all: (root: HTMLElement) => {
    define();
    root.innerHTML = `<div class="m-4 flex w-[36rem] flex-col gap-6">${user}${assistant(true)}</div>`;
    const [first, second] = root.querySelectorAll<HTMLElement>("kind-message");
    wireUser(first as HTMLElement);
    wireAssistant(second as HTMLElement, true);
  },
  "no-callbacks": (root: HTMLElement) => {
    define();
    root.innerHTML = `<div class="m-4 w-[36rem]">${assistant(false)}</div>`;
    wireAssistant(root.querySelector("kind-message") as HTMLElement, false);
  },
  more: moreCase,
  "read-aloud": readAloudCase,
  chat: (root: HTMLElement) => {
    define();
    defineConversation();
    root.innerHTML = `
      <kind-conversation aria-label="Conversation" message-count="2"
        class="m-4 h-[40rem] w-[44rem] rounded-xl border border-[var(--kind-color-border)]">
        <kind-conversation-viewport>
          <kind-conversation-content>
            <kind-conversation-row value="q" index="0">${user}</kind-conversation-row>
            <kind-conversation-row value="a" index="1">
              <kind-message aria-label="Assistant message" message-role="assistant" status="streaming" can-regenerate>
                <kind-message-content><kind-markdown streaming></kind-markdown></kind-message-content>
                <kind-message-toolbar hidden>${actions(button("regenerate", "Regenerate"))}</kind-message-toolbar>
              </kind-message>
            </kind-conversation-row>
          </kind-conversation-content>
        </kind-conversation-viewport>
      </kind-conversation>`;
    const [first, second] = root.querySelectorAll<HTMLElement>("kind-message");
    wireUser(first as HTMLElement);
    const reply = second as HTMLElement;
    reply.addEventListener("regenerate", () => calls.push("regenerate"));
    const markdown = reply.querySelector("kind-markdown") as HTMLElement;
    let text = "";
    Object.assign(window, {
      kindMessage: {
        calls,
        source: answer,
        append: (chunk: string) => {
          text += chunk;
          reply.setAttribute("text", text);
          markdown.setAttribute("source", text);
        },
        finish: () => {
          reply.setAttribute("status", "complete");
          markdown.removeAttribute("streaming");
        },
      },
    });
  },
  author: authorCase(false),
  "author-clock": authorCase(true),
  outcomes: outcomesCase,
  delivery: deliveryCase,
  options: optionsCase(false),
  refusing: optionsCase(true),
  "no-options": optionsCase(false, true),
};
