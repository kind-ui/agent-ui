/** An immutable snapshot and a change signal, which every render layer reads in its own idiom. */
export interface RuntimeStore<S> {
  get(): S;
  /** Listeners take no payload and read `get()` again. Changes inside one microtask notify once. */
  subscribe(listener: () => void): () => void;
}

export interface WritableRuntimeStore<S> extends RuntimeStore<S> {
  set(next: S): void;
}

export function createRuntimeStore<S>(initial: S): WritableRuntimeStore<S> {
  let state = initial;
  let notified = initial;
  let queued = false;
  const listeners = new Set<() => void>();

  const notify = () => {
    queued = false;
    if (state === notified) return;
    notified = state;
    for (const listener of [...listeners]) if (listeners.has(listener)) listener();
  };

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(next) {
      state = next;
      if (queued) return;
      queued = true;
      queueMicrotask(notify);
    },
  };
}
