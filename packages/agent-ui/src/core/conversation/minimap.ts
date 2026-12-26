import { bindDrag, type VirtualItem } from "@ui-sdk/core";
import type { ConversationOptions, ConversationState } from "./conversation.js";

/** Turn marks closer than this, in pixels, merge into one, so a long thread's minimap stays a short gradient. */
const STEP = 3;
/** A turn mark's height, in pixels. */
const MARK = 2;
/** The smallest window, as a fraction of the track, so a very long thread still shows where the view is. */
const MIN_WINDOW = 0.02;

const TURN = "var(--kind-conversation-minimap-turn)";
const FILL = "var(--kind-conversation-minimap-fill)";

/** Where each row starts when every row has `size(index)`: `count + 1` offsets, the total last. */
export const rowStarts = (count: number, size: (index: number) => number): Float64Array => {
  const starts = new Float64Array(count + 1);
  for (let index = 0; index < count; index++) starts[index + 1] = (starts[index] ?? 0) + size(index);
  return starts;
};

/** The row holding `at` in `starts`: the last that starts at or before it, or -1 with no rows. */
export const rowAt = (starts: Float64Array, at: number): number => {
  const count = starts.length - 1;
  if (count <= 0) return -1;
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((starts[middle] ?? 0) <= at) low = middle;
    else high = middle - 1;
  }
  return low;
};

/**
 * Maps a scroll offset into `starts`' layout: within a rendered row, by how far into it the offset falls, so the view
 * lines up with the rows the minimap draws; elsewhere, scaled from the scroller's `total`.
 */
export const toLayout = (
  rows: readonly VirtualItem[],
  starts: Float64Array,
  at: number,
  total = starts[starts.length - 1] ?? 0,
): number => {
  const layout = starts[starts.length - 1] ?? 0;
  const row = rows.find(({ start, size }) => at >= start && at < start + size);
  if (row && row.index + 1 < starts.length) {
    const from = starts[row.index] ?? 0;
    const to = starts[row.index + 1] ?? from;
    return from + ((at - row.start) / row.size) * (to - from);
  }
  return total > 0 ? Math.min(Math.max(at / total, 0), 1) * layout : 0;
};

/** The view's place on the minimap, as fractions of the track: `top` and `size` between 0 and 1. */
export const minimapWindow = (
  rows: readonly VirtualItem[],
  starts: Float64Array,
  view: { top: number; height: number; total: number },
): { top: number; size: number } => {
  const layout = starts[starts.length - 1] ?? 0;
  if (layout <= 0 || view.total <= 0) return { top: 0, size: 1 };
  const from = toLayout(rows, starts, view.top, view.total) / layout;
  const to = toLayout(rows, starts, view.top + view.height, view.total) / layout;
  const size = Math.min(Math.max(to - from, MIN_WINDOW), 1);
  return { top: Math.min(Math.max(from, 0), 1 - size), size };
};

/**
 * The minimap's lines as one CSS gradient over a track `height` pixels tall: each turn a block, with a mark where it
 * starts. One background, so a thread of any length adds no elements, and marks closer than 3px merge.
 */
export const minimapLines = (starts: Float64Array, turns: readonly number[], height: number): string => {
  const layout = starts[starts.length - 1] ?? 0;
  if (starts.length < 2 || height <= 0 || layout <= 0) return "none";
  const stops: string[] = [];
  let cursor = 0;
  let last = Number.NEGATIVE_INFINITY;
  for (const index of turns) {
    const start = starts[index];
    if (start === undefined || index >= starts.length - 1) continue;
    const at = Math.min(Math.round((start / layout) * height), height - MARK);
    if (at < last + STEP || at < cursor) continue;
    if (at > cursor) stops.push(`${FILL} ${cursor}px ${at}px`);
    stops.push(`${TURN} ${at}px ${at + MARK}px`);
    cursor = at + MARK;
    last = at;
  }
  if (cursor < height) stops.push(`${FILL} ${cursor}px ${height}px`);
  return `linear-gradient(${stops.join(", ")})`;
};

type MinimapSource = {
  viewport: () => HTMLElement | undefined;
  content: () => HTMLElement | undefined;
  virtualize: () => boolean;
  count: () => number;
  estimate: (index: number) => number;
  turnStart: () => ((index: number) => boolean) | undefined;
  /** The virtualizer's rendered rows, with `virtualize`. */
  rows: () => readonly VirtualItem[];
  /** The rows' measured height together, with `virtualize`. */
  size: () => number;
  /** The content's top padding, which sits above the first row. */
  padding: () => number;
  /** How far the viewport has scrolled. */
  scrollTopOf: (el: HTMLElement) => number;
  /** The rendered rows' elements by index. */
  rowElements: () => ReadonlyMap<number, HTMLElement>;
  /** Brings a row into the middle of the view at once. */
  jump: (index: number) => void;
};

export type Minimap = {
  /** Draws the minimap into `el` and keeps it current; returns its cleanup. */
  bind: (el: HTMLElement) => () => void;
  /** Draws the lines again in the next frame, as the messages change. */
  lines: () => void;
  /** Moves the window in the next frame, as the view scrolls or the rows measure. */
  view: () => void;
  /** Jumps to the message under a press, and follows the drag it starts. */
  press: (event: PointerEvent) => void;
  /** Stops a drag in progress. */
  destroy: () => void;
};

/** What a conversation hands its minimap, which loads apart from it. */
export type MinimapHost = {
  context: {
    element: (slot: "viewport" | "content") => HTMLElement | undefined;
    options: () => ConversationOptions;
    store: { get: () => ConversationState; subscribe: (listener: () => void) => () => void };
  };
  estimate: (options: ConversationOptions) => (index: number) => number;
  virtual: { scrollToIndex: (index: number, options: { align: "center"; behavior: "instant" }) => void };
  stick: { release: () => void };
  padding: () => number;
  // Handed over rather than imported, so the minimap's chunk shares no module with the conversation's.
  scrollTopOf: (el: HTMLElement) => number;
  rowElements: ReadonlyMap<number, HTMLElement>;
};

/** The minimap of a conversation, kept current as its messages and rows change. */
export const createMinimap = ({
  context: { element, options, store },
  estimate,
  virtual,
  stick,
  padding,
  scrollTopOf,
  rowElements,
}: MinimapHost): Minimap => {
  const minimap = drawMinimap({
    viewport: () => element("viewport"),
    content: () => element("content"),
    virtualize: () => store.get().virtualize,
    count: () => store.get().messageCount,
    estimate: (index) => estimate(options())(index),
    turnStart: () => options().turnStart,
    rows: () => store.get().rows,
    size: () => store.get().size,
    padding,
    scrollTopOf,
    rowElements: () => rowElements,
    jump: (index) => {
      stick.release();
      if (store.get().virtualize) virtual.scrollToIndex(index, { align: "center", behavior: "instant" });
      else rowElements.get(index)?.scrollIntoView({ block: "center", behavior: "instant" });
    },
  });
  let drawn = { rows: store.get().rows, count: store.get().messageCount };
  const unsubscribe = store.subscribe(() => {
    const { rows, messageCount, minimap: shown } = store.get();
    if (!shown || (rows === drawn.rows && messageCount === drawn.count)) return;
    if (messageCount !== drawn.count) minimap.lines();
    else minimap.view();
    drawn = { rows, count: messageCount };
  });
  return {
    ...minimap,
    destroy: () => {
      unsubscribe();
      minimap.destroy();
    },
  };
};

/**
 * A long conversation's minimap: a turn's mark and its answer's block, drawn to scale down a track as one gradient, and
 * the view's window over them. Both are inline custom properties written once a frame, so scrolling renders nothing.
 */
const drawMinimap = (source: MinimapSource): Minimap => {
  let el: HTMLElement | undefined;
  let frame = 0;
  let dirtyLines = false;
  let starts: Float64Array = new Float64Array(1);
  let drawnCount = -1;
  let turns: number[] = [];
  let turnsFor: [number, ((index: number) => boolean) | undefined] = [-1, undefined];
  // Every row is measured again only when the count or the minimap's size changes, or the last row moved; otherwise
  // only the last row, which is the one a streamed chunk grows.
  let measureAll = true;
  let stop: (() => void) | undefined;

  const measuredStarts = () => {
    const content = source.content();
    const count = source.count();
    const rows = source.rowElements();
    if (!content) return rowStarts(count, source.estimate);
    const top = content.getBoundingClientRect().top + source.padding();
    if (!measureAll && starts.length === count + 1 && count > 0) {
      const last = rows.get(count - 1)?.getBoundingClientRect();
      if (last && Math.abs(last.top - top - (starts[count - 1] ?? 0)) < 0.5) {
        starts[count] = last.bottom - top;
        return starts;
      }
    }
    const next = new Float64Array(count + 1);
    for (let index = 0; index < count; index++) {
      const row = rows.get(index)?.getBoundingClientRect();
      // A row with no element takes no room, keeping the end the row before it recorded.
      next[index] = row ? Math.max(row.top - top, next[index] ?? 0) : (next[index] ?? 0);
      next[index + 1] = row ? row.bottom - top : Math.max(next[index + 1] ?? 0, next[index] ?? 0);
    }
    measureAll = false;
    return next;
  };

  const turnsOf = (count: number) => {
    const turnStart = source.turnStart();
    if (turnsFor[0] === count && turnsFor[1] === turnStart) return turns;
    turns = [];
    if (turnStart) for (let index = 0; index < count; index++) if (turnStart(index)) turns.push(index);
    turnsFor = [count, turnStart];
    return turns;
  };

  const drawLines = () => {
    if (!el) return;
    const count = source.count();
    if (count !== drawnCount) measureAll = true;
    starts = source.virtualize() ? rowStarts(count, source.estimate) : measuredStarts();
    drawnCount = count;
    el.style.setProperty(
      "--kind-conversation-minimap-lines",
      minimapLines(starts, turnsOf(count), el.clientHeight),
    );
  };

  const jumpAt = (y: number) => {
    if (!el) return;
    const box = el.getBoundingClientRect();
    if (box.height <= 0) return;
    const ratio = Math.min(Math.max((y - box.top) / box.height, 0), 1);
    const index = rowAt(starts, ratio * (starts[starts.length - 1] ?? 0));
    if (index >= 0) source.jump(index);
  };

  const drawView = () => {
    const viewport = source.viewport();
    if (!el || !viewport?.isConnected) return;
    const { top, size } = minimapWindow(source.virtualize() ? source.rows() : [], starts, {
      top: source.scrollTopOf(viewport) - source.padding(),
      height: viewport.clientHeight,
      total: source.virtualize() ? source.size() : (starts[starts.length - 1] ?? 0),
    });
    el.style.setProperty("--kind-conversation-window-top", String(top));
    el.style.setProperty("--kind-conversation-window-size", String(size));
  };

  const schedule = () => {
    if (frame || !el) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (dirtyLines || source.count() !== drawnCount) drawLines();
      dirtyLines = false;
      drawView();
    });
  };

  const lines = () => {
    dirtyLines = true;
    schedule();
  };

  return {
    bind: (next) => {
      el = next;
      dirtyLines = true;
      measureAll = true;
      const resize =
        typeof ResizeObserver === "function"
          ? new ResizeObserver((entries) => {
              if (entries.some((entry) => entry.target === next)) measureAll = true;
              lines();
            })
          : undefined;
      resize?.observe(next);
      // Unvirtualized, the lines are the rows' measured places, which move as the content grows.
      const content = source.content();
      if (content && !source.virtualize()) resize?.observe(content);
      schedule();
      return () => {
        resize?.disconnect();
        stop?.();
        stop = undefined;
        cancelAnimationFrame(frame);
        frame = 0;
        if (el === next) el = undefined;
      };
    },
    lines,
    view: schedule,
    press: (event) => {
      if (!el || event.button !== 0) return;
      event.preventDefault();
      stop?.();
      stop = bindDrag(el, event, {
        cancelOnEscape: true,
        onMove: ({ y }) => jumpAt(y),
        onEnd: () => {
          stop = undefined;
        },
      });
      jumpAt(event.clientY);
    },
    destroy: () => {
      stop?.();
      stop = undefined;
    },
  };
};
