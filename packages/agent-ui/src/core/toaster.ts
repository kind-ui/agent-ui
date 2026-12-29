import type { ToastOptions, ToastRegionOptions } from "@ui-sdk/core/toast";
import type { Label, LabelDefinition, LabelOptions } from "./messages.js";
import type { MotionMode } from "./motion/index.js";

export type ToasterMessages = { dismiss: Label };
export const TOASTER_MESSAGES: LabelDefinition<ToasterMessages> = {
  name: "toaster",
  defaults: { dismiss: "Dismiss" },
};

/** The part of a UI SDK toast queue (`toast`, or `createToaster()`) that components raise toasts into. */
export type ToastQueue = ((message: string, options?: ToastOptions<string>) => string) & {
  dismiss(id?: string): void;
};

/** A change to a toast that's showing: a field set to `undefined` no longer applies. */
export type ToastUpdate<Content = string> = {
  [Key in keyof ToastOptions<Content>]?: ToastOptions<Content>[Key] | undefined;
};

/** What `promise` shows while a Promise runs and once it settles. */
export type ToastPromiseMessages<Content = string, Value = unknown> = {
  /** While it's pending. */
  loading: ToastOptions<Content>;
  /** Once it resolves. Without it, the toast closes. */
  success?: ToastOptions<Content> | ((value: Value) => ToastOptions<Content>);
  /** Once it rejects. Without it, the toast closes. */
  error?: ToastOptions<Content> | ((error: unknown) => ToastOptions<Content>);
};

/**
 * A toast manager, yours or UI SDK's, as components raise toasts into it. Pass your app's own manager wrapped in one
 * of these, and a component's toasts go where the rest of your app's do.
 */
export type ToastAdapter<Content = string> = {
  /** Shows a toast and returns its id: `toast.id` when it has one. */
  add(toast: ToastOptions<Content>): string;
  /**
   * Changes a toast that's showing. A field set to `undefined` no longer applies. Returns `false` when the toast was
   * gone, so the component adds it again.
   */
  update(id: string, toast: ToastUpdate<Content>): boolean | undefined | void;
  /** Closes one toast, or every one without an id. */
  close(id?: string): void;
  /** Shows a loading toast for a Promise, then turns it into what it settled to. Returns its id. */
  promise<Value>(
    promise: Promise<Value> | (() => Promise<Value>),
    messages: ToastPromiseMessages<Content, Value>,
  ): string;
};

/** A toast manager the Toaster shows: its toasts, newest first, and when they change. */
export type ToastSource<Content = string> = Omit<ToastAdapter<Content>, "promise"> &
  Partial<Pick<ToastAdapter<Content>, "promise">> & {
    /** The toasts showing, newest first. */
    toasts(): readonly (ToastOptions<Content> & { id: string })[];
    /** Calls `listener` whenever a toast is added, updated or closed. Returns a function that stops it. */
    subscribe(listener: () => void): () => void;
  };

/** Where a component's toasts go: a UI SDK toast queue, or an adapter over your own manager. */
export type ToastTarget = ToastQueue | ToastAdapter;

type Settled<Content, Value> = ToastOptions<Content> | ((value: Value) => ToastOptions<Content>) | undefined;

/** `promise` over `add`, `update` and `close`, for a manager that has none. */
export function toastPromise<Content, Value>(
  adapter: Pick<ToastAdapter<Content>, "add" | "update" | "close">,
  promise: Promise<Value> | (() => Promise<Value>),
  { loading, success, error }: ToastPromiseMessages<Content, Value>,
): string {
  const id = adapter.add({ duration: Number.POSITIVE_INFINITY, ...loading, type: "loading" });
  const settle = <V>(type: "success" | "error", message: Settled<Content, V>, value: V) => {
    if (message === undefined) return adapter.close(id);
    // A toast closed while loading stays closed.
    adapter.update(id, {
      duration: undefined,
      ...(typeof message === "function" ? message(value) : message),
      type,
    });
  };
  let running: Promise<Value>;
  try {
    running = typeof promise === "function" ? promise() : promise;
  } catch (thrown) {
    running = Promise.reject(thrown);
  }
  running.then(
    (value) => settle("success", success, value),
    (reason) => settle("error", error, reason),
  );
  return id;
}

const adapters = new WeakMap<object, ToastAdapter<unknown>>();

/** The adapter for where a component's toasts go: an adapter as it is, or one over a UI SDK toast queue. */
export function toastAdapter<Content = string>(
  target: ToastQueue | ToastAdapter<Content>,
): ToastAdapter<Content> {
  if (typeof target !== "function") return target;
  const found = adapters.get(target);
  if (found) return found as ToastAdapter<Content>;
  const queue = target as ToastQueue & {
    update?: (id: string, toast: ToastUpdate<string>) => boolean;
    promise?: ToastAdapter<string>["promise"];
  };
  const add = ({ title, ...toast }: ToastOptions<string>) => queue(title as string, toast);
  const adapter: ToastAdapter<string> = {
    add,
    update: (id, toast) =>
      queue.update ? queue.update(id, toast) : (add({ ...toast, id } as ToastOptions<string>), true),
    close: (id) => queue.dismiss(id),
    promise: (promise, messages) =>
      queue.promise ? queue.promise(promise, messages) : toastPromise(adapter, promise, messages),
  };
  adapters.set(target, adapter as ToastAdapter<unknown>);
  return adapter as unknown as ToastAdapter<Content>;
}

/** The Toaster is UI SDK's `ToastRegion` with Kind's styles, so these are the region's options and `motion`. */
export type ToasterOptions = Pick<
  ToastRegionOptions,
  "side" | "align" | "maxVisible" | "expanded" | "pendingAnnouncement"
> &
  LabelOptions<ToasterMessages> & {
    /**
     * The toasts it shows: a queue from UI SDK's `createToaster()`, or your app's own toast manager as a `ToastSource`,
     * whose toasts it renders and closes through it. Make either once: a new object is a new list.
     * @default the shared `toast`
     */
    toaster?: ToastRegionOptions["toaster"] | ToastSource<any>;
    /**
     * The key that moves focus into the toasts and back, like `"F6"`. `false` or `null` leaves it to your app.
     * @default "F6"
     */
    shortcut?: string | false | null;
    /**
     * `"reduced"` only fades, `"none"` doesn't animate, and `"auto"` follows `prefers-reduced-motion`.
     * @default "auto"
     */
    motion?: MotionMode;
    /**
     * Called with a toast's id once it has left the page, after its exit animation, so you can drop it from your own
     * store without cutting the animation short.
     */
    onRemove?: ((id: string) => void) | undefined;
  };
