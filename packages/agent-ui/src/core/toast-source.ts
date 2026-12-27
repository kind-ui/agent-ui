import type { Toaster, ToastOptions } from "@ui-sdk/core/toast";
import type { ToastSource } from "./toaster.js";

type Region = Toaster<any>;

const mirrors = new WeakMap<object, Region>();

/**
 * The UI SDK queue a Toaster's region shows: a queue as it is, or one from the layer's `createToaster` that mirrors a
 * `ToastSource` while a region shows it. A toast the region closes (its timer, a swipe, Close) is closed in the source
 * too.
 */
export function toastRegionQueue<Queue extends Region>(
  toaster: Queue | ToastSource<any> | undefined,
  createToaster: () => Queue,
): Queue | undefined {
  if (!toaster || typeof toaster === "function") return toaster;
  let mirror = mirrors.get(toaster) as Queue | undefined;
  if (!mirror) {
    mirror = mirrorToasts(toaster, createToaster());
    mirrors.set(toaster, mirror);
  }
  return mirror;
}

function mirrorToasts<Queue extends Region>(source: ToastSource<any>, queue: Queue): Queue {
  // The source's toast each id shows, and the ids the region closed until the source drops them too.
  const shown = new Map<string, object>();
  const closed = new Set<string>();
  let dropping = false;
  const sync = () => {
    const items = source.toasts();
    const ids = new Set(items.map((item) => item.id));
    for (const id of closed) if (!ids.has(id)) closed.delete(id);
    for (const id of [...shown.keys()]) {
      if (ids.has(id)) continue;
      shown.delete(id);
      dropping = true;
      queue.dismiss(id);
      dropping = false;
    }
    // Oldest first, so the newest is on top.
    for (const item of [...items].reverse()) {
      const { id } = item;
      if (closed.has(id) || shown.get(id) === item) continue;
      const known = shown.has(id);
      shown.set(id, item);
      const toast: ToastOptions<any> = {
        ...item,
        onDismiss: (details) => {
          item.onDismiss?.(details);
          if (details.canceled || dropping) return;
          shown.delete(id);
          closed.add(id);
          source.close(id);
        },
      };
      if (!known || !queue.update(id, toast)) queue(toast);
    }
  };
  // The region subscribes as it shows and attaches a moment later, so the first toasts wait for it rather than
  // mounting UI SDK's own region beside it.
  const subscribe = queue.subscribe;
  let regions = 0;
  let stop: (() => void) | undefined;
  queue.subscribe = (listener) => {
    const off = subscribe(listener);
    if (regions++ === 0) {
      stop = source.subscribe(sync);
      queueMicrotask(() => {
        if (stop) sync();
      });
    }
    let on = true;
    return () => {
      off();
      if (!on) return;
      on = false;
      if (--regions === 0) {
        stop?.();
        stop = undefined;
      }
    };
  };
  return queue;
}
