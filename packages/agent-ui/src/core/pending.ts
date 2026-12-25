import type { PrimitiveContext } from "@ui-sdk/core";

type PendingContext<State extends object> = Pick<PrimitiveContext<unknown, object, string>, "onDestroy"> & {
  store: { get(): State; set(state: NoInfer<Partial<State>>): void };
};

type Outcome = "done" | "failed";

export interface PendingActionOptions<Key extends string> {
  /** The boolean state key that is `true` while a call is pending. */
  state: Key;
  /**
   * What the call acts on, like an approval's `approvalKey`. A result after it changes is stale and keeps the
   * lock, so call `release` when the key changes. Without it, only `release` and destroy make a result stale.
   */
  key?: () => string;
}

export interface PendingAction<State extends object = object> {
  /**
   * Sets the state key and calls `call` (a throw counts as a rejection). Returns `undefined` and calls nothing
   * while a call is pending. Resolves with `"stale"`, writing nothing, when the action was released or destroyed,
   * or `key` changed, before the call settled; otherwise clears the state key.
   */
  run(
    call: () => unknown,
    changes?: {
      /** State written together with lock acquisition. */
      start?: Partial<State>;
      /** State written together with lock release on a current result. */
      settle?: (outcome: Outcome) => Partial<State>;
    },
  ): Promise<Outcome | "stale"> | undefined;
  /** Clears the state key and makes a pending call's result stale, as when the host replaces a request. */
  release(): void;
}

/** One action at a time, with the spec §4.1 lock: disabled at once, available again on failure, late results ignored. */
export function createPendingAction<
  Key extends string,
  State extends Record<Key, boolean> = Record<Key, boolean>,
>(context: PendingContext<State>, options: PendingActionOptions<Key>): PendingAction<State> {
  const setPending = (pending: boolean, patch?: Partial<State>) =>
    context.store.set({ ...patch, [options.state]: pending });
  let current = 0;
  context.onDestroy(() => {
    current++;
  });
  return {
    run(call, changes) {
      if (context.store.get()[options.state]) return undefined;
      const id = ++current;
      const key = options.key?.();
      setPending(true, changes?.start);
      const settle = (outcome: Outcome) => {
        if (id !== current || options.key?.() !== key) return "stale";
        setPending(false, changes?.settle?.(outcome));
        return outcome;
      };
      return new Promise((resolve) => resolve(call())).then(
        () => settle("done"),
        () => settle("failed"),
      );
    },
    release() {
      current++;
      setPending(false);
    },
  };
}
