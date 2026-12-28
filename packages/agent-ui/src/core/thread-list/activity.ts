import { announce } from "@ui-sdk/core";
import type { ToastOptions } from "@ui-sdk/core/toast";
import type { Thread } from "../../types/index.js";
import { type ToastTarget, toastAdapter } from "../toaster.js";
import { plainText, WORDS } from "../words.js";

type Status = Thread["status"];

const ACTIVE: ReadonlySet<Status> = new Set(["queued", "running", "awaiting-approval", "awaiting-input"]);

// What a change of status means for someone looking elsewhere, or nothing.
const changeOf = (before: Status, after: Status) => {
  if (before === after) return undefined;
  if (after === "awaiting-approval") return { words: "needs approval", type: "warning" } as const;
  if (after === "awaiting-input") return { words: "needs input", type: "warning" } as const;
  if (after === "error") return { words: "failed", type: "error" } as const;
  if (after === "complete" && ACTIVE.has(before)) return { words: WORDS.finished, type: "success" } as const;
  return undefined;
};

export interface ThreadActivityOptions {
  threads: readonly Thread[];
  /** The open thread, which needs no telling. */
  value: string | null;
  toaster: ToastTarget | undefined;
  /** The toast's Open button, while a thread can be opened. */
  open: (thread: Thread) => { label: string; href?: string; onAction: (event?: Event) => void } | undefined;
}

/**
 * Tells the person when a thread they aren't looking at needs them or ends its run: a toast each with a `toaster`,
 * else one polite announcement. A thread's first status is silent, and its toast goes once it's opened, archived or runs
 * again.
 */
export function createThreadActivity() {
  const seen = new Map<string, Status>();
  // The threads with a toast up, and the queue it went into.
  const raised = new Map<string, ToastTarget>();
  const toastId = (id: string) => `kind-thread-${id}`;
  // Also from the current queue, since an earlier list on this page may have raised it.
  const drop = (id: string, toaster: ToastTarget | undefined) => {
    const target = raised.get(id) ?? toaster;
    if (target) toastAdapter(target).close(toastId(id));
    raised.delete(id);
  };

  const update = ({ threads, value, toaster, open }: ThreadActivityOptions) => {
    // Toasts left in a queue the list no longer shows.
    for (const [id, queue] of raised) if (queue !== toaster) drop(id, toaster);
    const said: string[] = [];
    const present = new Set<string>();
    for (const thread of threads) {
      present.add(thread.id);
      const known = seen.has(thread.id);
      const before = seen.get(thread.id);
      seen.set(thread.id, thread.status);
      if (
        thread.id === value ||
        thread.archived ||
        thread.status === "running" ||
        thread.status === "queued"
      ) {
        drop(thread.id, toaster);
        continue;
      }
      const change = known ? changeOf(before, thread.status) : undefined;
      if (!change) {
        // It moved on to a status with nothing to say.
        if (known && before !== thread.status) drop(thread.id, toaster);
        continue;
      }
      const message = `${plainText(thread.title)} ${change.words}`;
      if (!toaster) {
        said.push(message);
        continue;
      }
      const waiting = change.type === "warning";
      // An update merges over the toast that's up, so what no longer applies is passed as `undefined`.
      const toast = {
        id: toastId(thread.id),
        title: message,
        type: change.type,
        // Announced politely, so a failure doesn't cut off what's being read.
        priority: "polite",
        // What it waits on stays up until it's opened or answered.
        ...(waiting && { duration: Number.POSITIVE_INFINITY }),
        description: waiting && thread.summary ? plainText(thread.summary) : undefined,
        action: open(thread),
      } as ToastOptions<string> & { id: string };
      const toasts = toastAdapter(toaster);
      if (raised.get(thread.id) !== toaster || toasts.update(toast.id, toast) === false) toasts.add(toast);
      raised.set(thread.id, toaster);
    }
    for (const id of raised.keys()) if (!present.has(id)) drop(id, toaster);
    for (const id of seen.keys()) if (!present.has(id)) seen.delete(id);
    if (said.length) announce(said.join(". "), { priority: "polite" });
  };
  // A list that leaves can't open its threads, so its toasts go with it.
  const dispose = () => {
    for (const id of raised.keys()) drop(id, undefined);
  };
  return { update, dispose };
}
