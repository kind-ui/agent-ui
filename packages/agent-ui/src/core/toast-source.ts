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
  // A copy of the fields each id shows, since a store may edit a toast in place, and the ids the region closed until
  // the source drops them too.
  const shown = new Map<string, Record<string, unknown>>();
  const closed = new Set<string>();
  let dropping = false;
  const same = (before: Record<string, unknown>, item: Record<string, unknown>) => {
    const keys = Object.keys(item);
    return keys.length === Object.keys(before).length && keys.every((key) => before[key] === item[key]);
  };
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
      const before = shown.get(id);
      if (closed.has(id) || (before && same(before, item))) continue;
      shown.set(id, { ...item });
      const toast: ToastOptions<any> = {
        ...item,
        onDismiss: (details) => {
          if (dropping) return;
          item.onDismiss?.(details);
          if (details.canceled) return;
          shown.delete(id);
          closed.add(id);
          source.close(id);
        },
      };
      // An update merges, so a field the toast no longer has is cleared.
      const cleared = Object.fromEntries(Object.keys(before ?? {}).map((key) => [key, undefined]));
      if (!before || !queue.update(id, { ...cleared, ...toast })) queue(toast);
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
