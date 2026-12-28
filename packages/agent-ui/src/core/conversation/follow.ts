import { createStickToBottom } from "@ui-sdk/core";
import { bindScroll, scrollTopOf } from "./position.js";
import { type ConversationVisibleRange, frameRange, visibleRange } from "./range.js";

export const newMessages = (count: number) => `${count} new message${count === 1 ? "" : "s"}`;

export interface FollowState {
  /** Whether new content scrolls into view, as `createStickToBottom` reports it. */
  following: boolean;
  /** Messages added below while not following, less any removed since. */
  newCount: number;
  /** The message count the state was last given. */
  count: number;
}

/** `prepend` is a count that grew above the reader (older history), which is never new. */
export type FollowEvent =
  | { type: "count"; count: number }
  | { type: "prepend"; count: number }
  | { type: "following"; following: boolean };

/** Spec §2 exception "Conversation new-message counter". `following` events come only from `createStickToBottom`. */
export function nextFollowState(prev: FollowState, event: FollowEvent): FollowState {
  if (event.type === "following") {
    return event.following ? { ...prev, following: true, newCount: 0 } : { ...prev, following: false };
  }
  if (prev.following || event.type === "prepend") return { ...prev, count: event.count };
  return { ...prev, count: event.count, newCount: Math.max(0, prev.newCount + event.count - prev.count) };
}

export type FollowSnapshot = {
  atBottom: boolean;
  following: boolean;
  unread: number;
};

export type FollowControllerOptions = {
  /** Disable automatic scrolling, or observe the viewport without controlling it. @default true */
  follow?: false | "observe";
  /** Start following when the viewport connects. @default true */
  initial?: boolean;
  /** How many items are already in the list. @default 0 */
  initialCount?: number;
  /** How far from the end still counts as at the bottom, in pixels. @default 24 */
  threshold?: number;
  /** Lets a host virtualizer bring an item into view from Jump or the minimap. */
  scrollToIndex?: (index: number, options: { behavior: ScrollBehavior }) => void;
  /** Stable key at an index. Without this, keys are stringified indices. */
  rowKey?: (index: number) => string;
  /** The first and last actually visible indices, inclusive, without overscan. */
  getVisibleRange?: () => readonly [first: number, last: number] | null;
  /** A host virtualizer's measured item offset, in pixels. */
  getItemOffset?: (index: number) => number | undefined;
  /** A host virtualizer's measured item size, in pixels. */
  getItemSize?: (index: number) => number | undefined;
  /** Reports changed visible endpoints at most once per animation frame. */
  onVisibleRangeChange?: (range: ConversationVisibleRange | null) => void;
};

export const followBinding = Symbol();

export type FollowController = {
  [followBinding]?: {
    viewport?: HTMLElement;
    revision: number;
    scrollToIndex?: NonNullable<FollowControllerOptions["scrollToIndex"]>;
    getItemOffset?: NonNullable<FollowControllerOptions["getItemOffset"]>;
    getItemSize?: NonNullable<FollowControllerOptions["getItemSize"]>;
    count: () => number;
    subscribe: (listener: () => void) => () => void;
  };
  /** Binds the host's viewport until the returned cleanup runs. */
  connect: (element: HTMLElement) => () => void;
  get: () => FollowSnapshot;
  subscribe: (listener: () => void) => () => void;
  /** Reports the next count. Use `prepend` for older history or `reset` when changing lists. */
  update: (count: number, change?: "append" | "prepend" | "reset") => void;
  /** Switches lists without disconnecting the viewport. */
  reset: (data: { count: number }) => void;
  /** Reports a host layout or measurement change after its scroll extent has been committed. */
  refresh: () => void;
  /** Goes to the newest item and resumes following. */
  jump: (behavior?: ScrollBehavior) => void;
  /** Pins to the end immediately, for example after a restore. */
  pin: () => void;
  /** Stops following before an intentional move away from the end. */
  release: () => void;
};

export function followStick(
  initial: boolean,
  read: () => FollowState,
  write: (state: FollowState, atBottom: boolean) => void,
  threshold?: number,
) {
  return createStickToBottom({
    initial,
    ...(threshold === undefined ? {} : { threshold }),
    onChange: ({ following, atBottom }) => {
      const state = read();
      write(
        following === state.following ? state : nextFollowState(state, { type: "following", following }),
        atBottom,
      );
    },
  });
}

/** Follow a host-owned viewport without mounting a Conversation. */
export function createFollowController({
  follow,
  initial = true,
  initialCount = 0,
  threshold,
  scrollToIndex,
  rowKey = String,
  getVisibleRange,
  getItemOffset,
  getItemSize,
  onVisibleRangeChange,
}: FollowControllerOptions = {}): FollowController {
  let state: FollowState = {
    following: follow === false ? false : initial,
    newCount: 0,
    count: initialCount,
  };
  let snapshot: FollowSnapshot = { atBottom: true, following: state.following, unread: 0 };
  const viewportListeners = new Set<() => void>();
  const binding: NonNullable<FollowController[typeof followBinding]> = {
    revision: 0,
    ...(scrollToIndex && { scrollToIndex }),
    ...(getItemOffset && { getItemOffset }),
    ...(getItemSize && { getItemSize }),
    count: () => state.count,
    subscribe(listener) {
      viewportListeners.add(listener);
      return () => viewportListeners.delete(listener);
    },
  };
  const atEnd = (element: HTMLElement) =>
    element.scrollHeight - element.clientHeight - scrollTopOf(element) <= (threshold ?? 24);
  let jumping = false;
  const range = frameRange(
    () => {
      const indices = getVisibleRange?.();
      return indices ? visibleRange(...indices, rowKey) : null;
    },
    () => (getVisibleRange ? onVisibleRangeChange : undefined),
  );
  const refresh = () => {
    if (binding.viewport) {
      if (follow !== undefined) observeViewport();
      range.schedule();
    }
    for (const listener of viewportListeners) listener();
  };
  const listeners = new Set<() => void>();
  const publish = (atBottom = snapshot.atBottom) => {
    const { following, newCount: unread } = state;
    if (following === snapshot.following && unread === snapshot.unread && atBottom === snapshot.atBottom)
      return;
    snapshot = { following, unread, atBottom };
    for (const listener of listeners) listener();
  };
  const observeViewport = () => {
    if (!binding.viewport) return;
    const atBottom = atEnd(binding.viewport);
    if (follow === "observe") state = nextFollowState(state, { type: "following", following: atBottom });
    publish(atBottom);
  };
  const stick = followStick(
    initial,
    () => state,
    (next, atBottom) => {
      state = next;
      if (!jumping) publish(atBottom);
    },
    threshold,
  );
  const jump = (behavior: ScrollBehavior = "instant") => {
    if (state.count > 0) scrollToIndex?.(state.count - 1, { behavior });
    if (follow !== undefined) {
      if (follow === "observe" && scrollToIndex && state.count > 0) {
        state = nextFollowState(state, { type: "following", following: true });
        publish();
      }
      return;
    }
    jumping = true;
    stick.scrollToBottom({ behavior });
    jumping = false;
    publish(binding.viewport ? atEnd(binding.viewport) : undefined);
  };
  let disconnect: (() => void) | undefined;
  const controller: FollowController = {
    [followBinding]: binding,
    get: () => snapshot,
    update(count, change = "append") {
      if (change === "reset") binding.revision++;
      state =
        change === "reset"
          ? { ...state, count, newCount: 0 }
          : nextFollowState(state, { type: change === "prepend" ? "prepend" : "count", count });
      const atBottom =
        change === "reset" && follow !== undefined && binding.viewport ? atEnd(binding.viewport) : undefined;
      if (follow === "observe" && atBottom !== undefined)
        state = nextFollowState(state, { type: "following", following: atBottom });
      publish(atBottom);
      refresh();
    },
    reset({ count }) {
      controller.update(count, "reset");
    },
    refresh,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    connect(element) {
      disconnect?.();
      if (follow !== undefined) {
        binding.viewport = element;
        const observe = () => {
          observeViewport();
          range.schedule();
        };
        const unbindScroll = bindScroll(element, observe);
        const Observer = element.ownerDocument.defaultView?.ResizeObserver;
        const resize = Observer ? new Observer(observe) : undefined;
        resize?.observe(element);
        refresh();
        const cleanup = () => {
          unbindScroll();
          resize?.disconnect();
          range.reset();
          delete binding.viewport;
          for (const listener of viewportListeners) listener();
        };
        disconnect = cleanup;
        return () => {
          if (disconnect !== cleanup) return;
          disconnect = undefined;
          cleanup();
        };
      }
      const property = "overflow-anchor";
      const overflowAnchor = element.style.getPropertyValue(property);
      const priority = element.style.getPropertyPriority(property);
      const unbind = stick.connect(element);
      binding.viewport = element;
      const track = getVisibleRange && onVisibleRangeChange;
      const unbindScroll = track ? bindScroll(element, range.schedule) : undefined;
      const Observer = element.ownerDocument.defaultView?.ResizeObserver;
      const resize = Observer && track ? new Observer(range.schedule) : undefined;
      resize?.observe(element);
      refresh();
      const cleanup = () => {
        unbindScroll?.();
        resize?.disconnect();
        range.reset();
        unbind();
        delete binding.viewport;
        for (const listener of viewportListeners) listener();
        if (element.style.getPropertyValue(property) !== "none") return;
        if (overflowAnchor) element.style.setProperty(property, overflowAnchor, priority);
        else element.style.removeProperty(property);
      };
      disconnect = cleanup;
      publish(atEnd(element));
      for (const listener of viewportListeners) listener();
      return () => {
        if (disconnect !== cleanup) return;
        disconnect = undefined;
        cleanup();
      };
    },
    jump,
    pin: () => jump("instant"),
    release: () => {
      if (follow === undefined) stick.release();
      else {
        state = nextFollowState(state, { type: "following", following: false });
        publish();
      }
    },
  };
  return controller;
}
