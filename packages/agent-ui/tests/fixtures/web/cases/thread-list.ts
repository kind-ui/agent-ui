import type { Thread } from "@kind-ui/agent-ui";
import type { AgentAction } from "@ui-sdk/web/agent";
import { defineThreadList } from "../../../../src/web/thread-list.js";
import { createToaster, defineToaster } from "../../../../src/web/toaster.js";
import {
  archivedThreads,
  customRowActions,
  doneThreads,
  threads as fixed,
  INBOX_NOW,
  inboxThreads,
  manyThreads,
  NOW,
  pinnedThreads,
  reordered,
  threadListHost,
} from "../../shared/thread-list.js";

const { host, select, newThread, rename, pin, share, rowAction, remove, loadMore, archive, move } =
  threadListHost();
const queue = createToaster();

export const allow = (step: AgentAction) => !step.confirm || host.permit;

const threadList =
  ({
    initial,
    confirmDelete,
    inbox,
    view,
    custom,
  }: {
    initial: Thread[];
    confirmDelete?: boolean;
    inbox?: boolean;
    view?: "archived";
    custom?: boolean;
  }) =>
  (root: HTMLElement) => {
    defineThreadList();
    const container = document.createElement("div");
    container.className = "flex h-[600px] w-[400px] flex-col p-2";
    const list = document.createElement("kind-thread-list");
    list.id = "threads";
    list.threads = initial;
    if (custom) {
      list.rowActions = customRowActions;
      list.canRowAction = true;
      list.addEventListener("threadrowaction", (event) =>
        rowAction(event.detail.value, event.detail.threadId, event.detail),
      );
    }
    list.value = inbox ? null : (initial[1]?.id ?? null);
    list.now = inbox ? INBOX_NOW : NOW;
    list.timeZone = "UTC";
    if (inbox) list.groupBy = "status";
    if (view) list.view = view;
    if (confirmDelete !== undefined) list.confirmDelete = confirmDelete;
    list.hasMore = initial.length > 100;
    Object.assign(list, {
      canSelect: true,
      canNew: true,
      canRename: true,
      canPin: true,
      canShare: true,
      canArchive: !!inbox,
      canUnarchive: !!inbox,
      canDelete: true,
      canLoadMore: true,
    });
    list.addEventListener("threadselect", (event) => {
      const { value, ...details } = event.detail;
      select(value, { ...details, cancel: () => event.preventDefault() });
    });
    list.addEventListener("threadnew", (event) => newThread(event.detail.value));
    list.addEventListener("threadrename", (event) => {
      const { value, waitUntil, ...details } = event.detail;
      waitUntil(rename(value, details));
    });
    list.addEventListener("pinchange", (event) => {
      const { value, ...details } = event.detail;
      pin(value, details);
    });
    list.addEventListener("threadshare", (event) => {
      const { value, ...details } = event.detail;
      share(value, details);
    });
    list.addEventListener("threaddelete", (event) => {
      const { value, waitUntil, ...details } = event.detail;
      waitUntil(remove(value, details));
    });
    list.addEventListener("loadmore", (event) => loadMore(event.detail));
    for (const type of ["threadarchive", "threadunarchive"] as const)
      list.addEventListener(type, (event) => {
        const { value, waitUntil, ...details } = event.detail;
        waitUntil(archive(value, details));
      });
    container.append(list);
    root.append(container);
    Object.assign(window, {
      kindHost: host,
      kindThreadList: {
        setThreads: (update: Thread[] | ((threads: Thread[]) => Thread[])) => {
          list.threads = typeof update === "function" ? update(list.threads ?? []) : update;
        },
        setValue: (value: string | null) => {
          list.value = value;
        },
        setStatus: (next: "idle" | "loading" | "error" | undefined) => {
          list.status = next;
        },
        manyThreads,
      },
    });
  };

const shell =
  ({ toasts }: { toasts?: boolean } = {}) =>
  (root: HTMLElement) => {
    defineThreadList();
    const container = document.createElement("div");
    container.className = "flex h-[600px] w-[340px] flex-col p-2";
    const list = document.createElement("kind-thread-list");
    list.id = "threads";
    list.threads = pinnedThreads;
    list.value = "t3";
    list.now = NOW;
    list.timeZone = "UTC";
    if (toasts) list.toaster = queue;
    list.setAttribute("hover-preview", "");
    Object.assign(list, {
      canSelect: true,
      canRename: true,
      canPin: true,
      canArchive: true,
      canUnarchive: true,
      canReorder: true,
    });
    const update = (next: (threads: Thread[]) => Thread[]) => {
      list.threads = next(list.threads ?? []);
    };
    const change = (id: string, values: Partial<Thread>) =>
      update((threads) => threads.map((each) => (each.id === id ? { ...each, ...values } : each)));
    list.addEventListener("threadselect", (event) => {
      const { value, ...details } = event.detail;
      select(value, { ...details, cancel: () => event.preventDefault() });
      event.preventDefault();
      list.value = value;
    });
    list.addEventListener("pinchange", (event) =>
      change(event.detail.value, { pinned: event.detail.pinned }),
    );
    list.addEventListener("threadreorder", (event) => {
      const { value, ...details } = event.detail;
      move(value, details);
      update((threads) => reordered(threads, details.order));
    });
    list.addEventListener("threadarchive", (event) => {
      const { value, waitUntil, ...details } = event.detail;
      waitUntil(archive(value, details).then(() => change(value, { archived: true })));
    });
    list.addEventListener("threadunarchive", (event) => change(event.detail.value, { archived: false }));
    container.append(list);
    if (toasts) {
      defineToaster();
      const toaster = document.createElement("kind-toaster");
      toaster.toaster = queue;
      container.append(toaster);
    }
    root.append(container);
    Object.assign(window, {
      kindHost: host,
      kindThreadList: {
        setThreads: (next: (threads: Thread[]) => Thread[]) => update(next),
        setValue: (value: string | null) => {
          list.value = value;
        },
      },
    });
  };

export const cases = {
  pinned: shell({ toasts: true }),
  background: shell(),
  all: threadList({ initial: fixed }),
  custom: threadList({ initial: fixed, custom: true }),
  "no-confirm": threadList({ initial: fixed, confirmDelete: false }),
  ten: threadList({ initial: manyThreads(10) }),
  thousand: threadList({ initial: manyThreads(1000) }),
  inbox: threadList({ initial: inboxThreads, inbox: true }),
  "nothing-waiting": threadList({ initial: doneThreads, inbox: true }),
  archived: threadList({ initial: archivedThreads, inbox: true, view: "archived" }),
};
