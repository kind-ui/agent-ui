import {
  type ActionDetails,
  announce,
  createController,
  createFocusRecovery,
  createRovingFocus,
  createVirtualizer,
  css,
  definePrimitive as defineUiSdkPrimitive,
  type FocusRecovery,
  keepFocus,
  type SlotDefinition,
  type StickToBottom,
  selects,
  type VirtualItem,
  type Virtualizer,
} from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { actionSource } from "../action-source.js";
import { definePrimitive } from "../define-primitive.js";
import { createListFocus, type ListFocus } from "../list-focus.js";
import { type LabelOptions, type Translate, translatorFor } from "../messages.js";
import { enter, exit, type MotionMode, resolveMotion } from "../motion/index.js";
import { inheritMotion, MOTION_SCOPE } from "../motion/scope.js";
import { createPendingAction } from "../pending.js";
import { type ScrollViewportProps, scrollTabIndex, scrollViewportProps } from "../scroll-viewport.js";
import { isSending } from "../sending.js";
import { followStick, newMessages, nextFollowState } from "./follow.js";
import type { TurnPreview } from "./follow-minimap.js";
import { CONVERSATION_MESSAGES, type ConversationMessages } from "./messages.js";
import type { Minimap } from "./minimap.js";

type TurnCard = ReturnType<typeof import("./minimap.js")["createTurnPreviewCard"]>;

import { type ConversationPosition, firstInView, indexOfKey, scrollTopOf, scrollViewTo } from "./position.js";
import { type ConversationVisibleRange, frameRange, visibleRange } from "./range.js";
import { bindConversationSelection } from "./selection.js";

export type ConversationController = {
  /** Scrolls to the newest message and follows new content again. */
  scrollToEnd: () => void;
  /** Call right before adding older messages above: the next `messageCount` increase keeps the reader's place and isn't counted as new. */
  prepend: () => void;
  /** Whether new content scrolls into view. */
  isFollowing: () => boolean;
  /** The rows to render now, with `virtualize`. */
  getRows: () => readonly VirtualItem[];
  /**
   * Scrolls the message at `index` to the middle of the view and stops following. Virtualized, through
   * `createVirtualizer`, which renders it first; else the row's `scrollIntoView`. Smooth only at full motion, and only
   * to a row that's rendered.
   */
  scrollToIndex: (index: number) => void;
  /** The rendered row of the message at `index`, or `undefined` while it isn't rendered. */
  rowElement: (index: number) => HTMLElement | undefined;
  /** Calls `listener` after the rendered rows or anything in them changes, until the returned function runs. */
  observe: (listener: () => void) => () => void;
  /** Where the reader is: the first message in view and how far into it, or `undefined` with nothing rendered. */
  position: () => ConversationPosition | undefined;
  /**
   * Brings the reader back to `position` before the next paint, or to the end, following, when it's `atEnd`,
   * `undefined` or its message is gone.
   */
  restore: (position: ConversationPosition | undefined) => void;
  /** Keeps the message at `index` rendered with `virtualize`, like a search's current match; `undefined` lets it go. */
  keepRow: (index: number | undefined) => void;
};

/** A handle for the `controller` option, to scroll and read a conversation from outside it. */
export const createConversationController = (): ConversationController =>
  createController<ConversationController>();

/** What the conversation shows in its rows' place: its messages, a skeleton while loading, or an error. */
export type ConversationStatus = "ready" | "loading" | "error";

const STATUSES: readonly ConversationStatus[] = ["ready", "loading", "error"];

/** What `onRetry` gets: `"retry-press"` for Retry, `"imperative"` for the api and agents, and who caused it. */
export type ConversationRetryDetails = ActionDetails & { reason: "retry-press" | "imperative" };

/** A thread's response activity, for the `activity` option. */
export type ConversationActivity = {
  /** The thread the status belongs to. A new thread's first status is read without an announcement. */
  thread: string;
  /** The chat's status, with `"aborted"` for a response that was stopped. */
  status: "ready" | "submitted" | "streaming" | "error" | "aborted";
};

const SCROLL_KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);

const isRunning = (status: ConversationActivity["status"]) =>
  status === "submitted" || status === "streaming";

export type ConversationOptions = LabelOptions<ConversationMessages> & {
  /** The conversation's role: `log` (default), `region`, `feed`, `group`, `none`, or `presentation`. */
  role?: ConversationRole;
  /** How the conversation's content is announced. Defaults to `polite`. */
  "aria-live"?: "off" | "polite" | "assertive";
  /** Vue's camel-case spelling of `aria-live`. */
  ariaLive?: ConversationOptions["aria-live"];
  /**
   * Announces a thread's response activity politely: "Responding" when a response starts, unless a Composer's
   * "Sending" already said so, and "Response complete" when it ends. Message announces a stop or a failure. A
   * thread's first status, and a change of `thread`, announce nothing.
   */
  activity?: ConversationActivity;
  /**
   * How many messages the conversation holds. Drives the new-message count, the empty part and virtualization.
   * @default 0
   */
  messageCount?: number;
  /** A focusable element to use when a focused row or control leaves. Defaults to the viewport. */
  focusFallback?: HTMLElement | (() => HTMLElement | null | undefined);
  /**
   * Renders only the rows in view, with `createVirtualizer`. Read once, when the conversation mounts.
   * @default false
   */
  virtualize?: boolean;
  /**
   * A row's height before it is measured, in pixels, with `virtualize`.
   * @default 120
   */
  estimateRowHeight?: number;
  /**
   * A row's height before it is measured, per message, with `virtualize`, like a short height for a person's message
   * and a taller one for an answer. Fewer rows then move as they measure. Wins over `estimateRowHeight`.
   */
  estimateRow?: (index: number) => number;
  /**
   * A stable key for the message at an index, so measured heights follow messages when the list changes, with `virtualize`.
   * @default String(index)
   */
  rowKey?: (index: number) => string;
  /** Called with the rows to render whenever they change, with `virtualize`. */
  onRowsChange?: (rows: readonly VirtualItem[]) => void;
  /** Reports the first and last visible rows, excluding overscan, or null when none are visible. */
  onVisibleRangeChange?: ((range: ConversationVisibleRange | null) => void) | undefined;
  /** A handle from `createConversationController()`, to scroll and read the conversation from outside it. */
  controller?: ConversationController;
  /**
   * `"loading"` shows the skeleton and `"error"` the error, in the rows' place; the empty part shows only while `"ready"`.
   * Set `messageCount` before `status` turns `"ready"`, so the loaded messages don't play the new-message entrance.
   * @default "ready"
   */
  status?: ConversationStatus;
  /**
   * The error's words, while `status` is `"error"`.
   * @default "Couldn't load this conversation"
   */
  error?: string;
  /**
   * Called when Retry is pressed. Shows Retry while `status` is `"error"`. Return a promise to keep Retry pending
   * until it settles; a rejection gives Retry back. A `status` change while it's pending drops the lock and ignores
   * the late result.
   */
  onRetry?: ((details: ConversationRetryDetails) => unknown) | undefined;
  /**
   * Indexes of messages to mark beside the scrollbar, like a search's matches. Marks closer than 4px merge into one.
   * @default []
   */
  marks?: readonly number[];
  /**
   * Indexes of messages that start a turn, drawn by `ConversationMarks` as a rail of "Turn N" buttons, one Tab stop
   * with arrow keys, Home and End between them. Pressing one scrolls its message into view.
   * @default []
   */
  turnMarks?: readonly number[];
  /**
   * Draws `ConversationMinimap` beside the scrollbar, with a jump button for each turn and a window over the part in
   * view. Press or drag the track to scroll. With `virtualize`, positions use estimated row heights.
   * @default false
   */
  minimap?: boolean;
  /**
   * `"auto"` follows `prefers-reduced-motion`. Every work row in the conversation's element (Step, Tool, Reasoning,
   * Terminal, Chain of Thought, Step Group and the other Step-based rows) that sets no `motion` of its own follows it;
   * a row a portal renders elsewhere doesn't. Left out, the conversation follows the nearest element around it with a
   * `data-kind-motion` attribute.
   * @default "auto"
   */
  motion?: MotionMode;
  /**
   * Names what the conversation shows, like a chat's id, to keep the reader's place in `positions`, with `virtualize`.
   * When it changes, the position under the old key is saved and the new key's restored, or the end; a conversation
   * that mounts with a saved position opens there, and one that unmounts saves it. A saved position waits for the
   * messages while there are none or `status` isn't `"ready"`. Needs `positions`.
   */
  positionKey?: string;
  /** Where each `positionKey`'s position is kept, shared by the conversations that read it. */
  positions?: Map<string, ConversationPosition>;
  /**
   * Whether the message at an index starts a turn, like a person's. When one arrives at the end, it rises to the top
   * of the view and the answer streams in below it: the end of the view is held at that message until the answer
   * passes the fold, then the conversation follows it again. Scrolling away lets go, as it always does.
   */
  turnStart?: (index: number) => boolean;
  /** Identifies minimap turns independently of turn anchoring. Defaults to `turnStart`. */
  minimapTurnStart?: (index: number) => boolean;
  /**
   * The preview a turn's tick in the turn rail, or its mark in the minimap, shows while hovered or focused: a title on
   * one line, an excerpt and when it was sent, read in the page's language and time zone. Takes the turn's message
   * index. Return `null` for no preview.
   */
  turnPreview?: (index: number) => TurnPreview | null;
  /**
   * Called when the reader nears the top, within a view's height of it, to add older messages above. The conversation
   * shows "Loading earlier messages" in `ConversationEarlier` until a promise it returns settles, keeps the reader's
   * place as the messages arrive, and doesn't count them as new. Asks again once the reader nears the top again.
   */
  onLoadEarlier?: (() => unknown) | undefined;
  /**
   * Whether there are older messages for `onLoadEarlier` to load. `false` shows "Beginning of conversation" instead.
   * @default true
   */
  hasEarlier?: boolean;
  /**
   * The index of the first message newer than the reader's last visit: `ConversationNewSince` in its row shows "New
   * since your last visit". Rows render `<ConversationNewSince index={index} />` before their message.
   */
  newSince?: number;
};

export type ConversationState = {
  t: Translate<ConversationMessages>;
  role: ConversationRole;
  live: NonNullable<ConversationOptions["aria-live"]>;
  /** The `messageCount` option. */
  messageCount: number;
  /** The `virtualize` option the conversation mounted with. */
  virtualize: boolean;
  /** The `motion` option, else the nearest scope's once the root binds, else `"auto"`. */
  motion: MotionMode;
  /** Internal: the `motion` option, which the root writes as `data-kind-motion` for the rows inside. */
  ownMotion: MotionMode | undefined;
  /** The `status` option. */
  status: ConversationStatus;
  /** The `error` option, or its default, while `status` is `"error"`; `undefined` otherwise, since agents read a set `error` as a failed action. */
  error: string | undefined;
  /** Whether `onRetry` is set. */
  canRetry: boolean;
  /** Whether `onLoadEarlier` is set. */
  canLoadEarlier: boolean;
  /** The `hasEarlier` option. */
  hasEarlier: boolean;
  /** Whether a promise `onLoadEarlier` returned is still pending. */
  loadingEarlier: boolean;
  /** The `newSince` option. */
  newSince: number | undefined;
  /** The `minimap` option. */
  minimap: boolean;
  /** Whether a promise `onRetry` returned is still pending. Agents wait on it. */
  pending: boolean;
  /** Whether the error appeared after the conversation mounted, so it's an alert rather than a status. */
  errorAlert: boolean;
  /** Whether new content scrolls into view. Set by `createStickToBottom`; listed in `controlled` for the agent snapshot only. */
  following: boolean;
  /** Messages added while not following. In the agent snapshot too. */
  newCount: number;
  /** Whether the jump control is still animating out after following resumed. */
  jumpExiting: boolean;
  /** The rows to render, with `virtualize`; empty otherwise. */
  rows: readonly VirtualItem[];
  /** The height of every row together, in pixels, with `virtualize`. */
  size: number;
  /** The `marks` option. Not synced, so a new mark renders only the marks. */
  marks: readonly number[];
  /** Where each mark sits, as its 4px step down the track: one per step that holds a marked message. */
  markSteps: readonly number[];
  /** The `turnMarks` option. Not synced, so a new turn renders only the rail. */
  turnMarks: readonly number[];
  /** The value of the turn tick holding the rail's Tab stop. */
  turnFocused: string | undefined;
  /** The position in `turnMarks` of the turn the view is in, or -1 before it's read. */
  turnCurrent: number;
  /** The position in `turnMarks` of the first tick the rail shows: a long thread shows a window of ticks. */
  turnWindow: number;
  /** The height of the marks' track, in pixels. */
  trackHeight: number;
  /** Room under the last message, in pixels, that keeps a new turn at the top of the view while its answer is short. */
  reserve: number;
};

export type ConversationApi = ConversationController & {
  /** Follows the viewport's end, for its slot. */
  stick: StickToBottom;
  /** Picks the rows in view with `virtualize`, for the viewport and row slots. */
  virtual: Virtualizer;
  /** Moves focus to the viewport when a focused row or the jump control leaves. */
  recovery: FocusRecovery;
  /** Plays the mount-only entrance on a row that wasn't rendered before, and keeps it for `rowElement`. */
  bindRow: (el: HTMLElement, index: number) => () => void;
  /** Notes the row holding focus, to keep it rendered with `virtualize`. Called by the content part. */
  noteFocus: (event: FocusEvent) => void;
  /** Keeps the browser's text selection through redraws while it holds the view still, and its rows rendered with `virtualize`. */
  bindSelection: (el: HTMLElement) => () => void;
  /** Restores the saved position for `positionKey` as the viewport binds, and saves it as it unbinds. */
  bindPosition: () => () => void;
  /** Internal: follows the `motion` of the scope around the root while the conversation sets none. */
  bindMotion: (el: HTMLElement) => () => void;
  /** Keeps the last scroll position, to save it once the viewport has left the page. Called by the viewport part. */
  noteScroll: () => void;
  /** Notes a wheel, touch or scrolling key while a selection holds the view, so clearing it doesn't follow again. */
  noteUserScroll: () => void;
  /** Watches the content for `observe`. Called by the content part. */
  bindContent: (el: HTMLElement) => () => void;
  /** Draws the minimap and its window, outside the store, so scrolling renders nothing. Called by the minimap part. */
  bindMinimap: (el: HTMLElement) => () => void;
  /** Jumps to the message under a press or drag on the minimap. Called by the minimap part. */
  pressMinimap: (event: PointerEvent) => void;
  /** Measures the marks' track and places the marks. Called by the marks part. */
  bindMarks: (el: HTMLElement) => () => void;
  /** Roving focus over the turn marks, for the turn mark slot. */
  turnFocus: ListFocus<ConversationState, MarkProps>;
  /** Shows a turn's preview beside its mark, or hides it: `"leave"` after a moment, `"close"` at once. */
  previewTurn: (el: HTMLElement, index: number | "leave" | "close", related?: EventTarget | null) => void;
  /** Notes keyboard focus entering or leaving the rail, which then centers its window on the focused tick. */
  noteRailFocus: (within: boolean) => void;
  /** Asks for older messages when the earlier part nears the view. Called by the earlier part. */
  bindEarlier: (el: HTMLElement) => () => void;
  /** Calls `onRetry`. Offered while `status` is `"error"`, `onRetry` is set and no retry is pending. */
  readonly retry: ((event?: Event) => void) | undefined;
};

const conversationRoles = ["log", "region", "feed", "group", "none", "presentation"] as const;
type ConversationRole = (typeof conversationRoles)[number];

type RowProps = { value: string; index: number };
type MarkProps = { value: string };
type TurnMarkProps = MarkProps & { ordinal: number };

type ConversationSlot<Props extends object, Public extends object = Record<never, never>> = SlotDefinition<
  ConversationState,
  ConversationApi,
  Props,
  Public
>;

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type ConversationPrimitive = ReturnType<
  typeof definePrimitive<
    ConversationOptions,
    ConversationState,
    ConversationApi,
    {
      root: ConversationSlot<BaseSlotProps>;
      viewport: ConversationSlot<ScrollViewportProps & BaseSlotProps>;
      content: ConversationSlot<BaseSlotProps, { rows: readonly VirtualItem[] }>;
      row: ConversationSlot<RowProps & BaseSlotProps>;
      jump: ConversationSlot<BaseSlotProps>;
      empty: ConversationSlot<BaseSlotProps>;
      "empty-title": ConversationSlot<BaseSlotProps>;
      "empty-description": ConversationSlot<BaseSlotProps>;
      skeleton: ConversationSlot<BaseSlotProps>;
      loading: ConversationSlot<BaseSlotProps>;
      error: ConversationSlot<BaseSlotProps>;
      "error-icon": ConversationSlot<BaseSlotProps>;
      "error-text": ConversationSlot<BaseSlotProps, { error: string }>;
      retry: ConversationSlot<BaseSlotProps, { retrying: boolean }>;
      earlier: ConversationSlot<BaseSlotProps, { label: string }>;
      "new-since": ConversationSlot<{ index: number } & BaseSlotProps>;
      marks: ConversationSlot<
        BaseSlotProps,
        { marks: readonly number[]; turns: readonly number[]; minimap: boolean }
      >;
      mark: ConversationSlot<MarkProps & BaseSlotProps>;
      "turn-rail": ConversationSlot<BaseSlotProps>;
      minimap: ConversationSlot<BaseSlotProps>;
      "turn-mark": ConversationSlot<TurnMarkProps & BaseSlotProps>;
    }
  >
>;

const statusOf = (options: ConversationOptions): ConversationStatus =>
  options.status && STATUSES.includes(options.status) ? options.status : "ready";

const presentation = (options: ConversationOptions) => ({
  t: translatorFor(CONVERSATION_MESSAGES, options),
  role: conversationRoles.find((role) => role === options.role) ?? "log",
  live: options["aria-live"] ?? options.ariaLive ?? "polite",
  messageCount: options.messageCount ?? 0,
  ...(options.motion === undefined ? {} : { motion: options.motion }),
  ownMotion: options.motion,
  status: statusOf(options),
  error: statusOf(options) === "error" ? (options.error ?? "Couldn't load this conversation") : undefined,
  canRetry: options.onRetry !== undefined,
  canLoadEarlier: options.onLoadEarlier !== undefined,
  hasEarlier: options.hasEarlier ?? true,
  newSince: options.newSince,
  minimap: options.minimap ?? false,
});

const saved = (options: ConversationOptions) =>
  options.positionKey === undefined ? undefined : options.positions?.get(options.positionKey);

/** A saved position away from the end, which the conversation opens at rather than following. */
const savedAway = (options: ConversationOptions) => {
  if (!options.virtualize) return false;
  const position = saved(options);
  return position !== undefined && !position.atEnd;
};

const estimateOf = (options: ConversationOptions) =>
  options.estimateRow ?? (() => options.estimateRowHeight ?? 120);

/** How many rows a virtualized conversation renders before its viewport is measured, as on the server. */
const SEEDED_ROWS = 8;

/**
 * The newest rows at their estimates, which server markup and the first client render share: a conversation opens at
 * its end, and the virtualizer has no rows until its viewport connects.
 */
const seededRows = (options: ConversationOptions): Pick<ConversationState, "rows" | "size"> => {
  const count = options.messageCount ?? 0;
  if (!options.virtualize || count === 0) return { rows: [], size: 0 };
  const estimate = estimateOf(options);
  const keyOf = (index: number) => options.rowKey?.(index) ?? String(index);
  const rows: VirtualItem[] = [];
  let start = 0;
  for (let index = 0; index < count; index++) {
    const size = estimate(index);
    if (index >= count - SEEDED_ROWS) rows.push({ index, key: keyOf(index), start, size });
    start += size;
  }
  return { rows, size: start };
};

const isEmpty = (state: ConversationState) => state.status === "ready" && state.messageCount === 0;

/** The earlier part's words: "Loading earlier messages", "Beginning of conversation", or none. */
export const earlierLabel = ({ loadingEarlier, hasEarlier, t }: ConversationState) =>
  loadingEarlier ? t("loadingEarlier") : hasEarlier ? "" : t("beginningOfConversation");

const showsEarlier = (state: ConversationState) =>
  state.canLoadEarlier && state.status === "ready" && state.messageCount > 0;

const prefersReduced = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How many ticks the turn rail shows at most: a longer thread shows a window of them around the current turn. */
export const TURN_WINDOW = 15;

/** The position of the first tick a rail of `count` turns shows, so the window of `size` holds `center` near its middle. */
export const turnWindow = (count: number, center: number, size = TURN_WINDOW): number =>
  Math.max(0, Math.min(count - size, center - Math.floor(size / 2)));

/** The position in `turns` (message indexes, ascending) of the turn holding the message at `index`. */
export const turnAt = (turns: readonly number[], index: number): number => {
  let at = 0;
  for (let position = 0; position < turns.length; position++)
    if ((turns[position] ?? 0) <= index) at = position;
  return at;
};

/** Marks closer than this, in pixels, merge into one. */
const MARK_STEP = 4;
const NO_MARKS: readonly number[] = [];

const sameNumbers = (a: readonly number[], b: readonly number[]) =>
  a === b || (a.length === b.length && a.every((value, index) => value === b[index]));

/** The 4px steps down a track of `height` that the marks at `positions` (0 to 1) fall on, each once, in order. */
const markSteps = (positions: readonly number[], height: number) => {
  const last = Math.max(Math.floor(height / MARK_STEP) - 1, 0);
  const steps = new Set(positions.map((at) => Math.min(Math.floor((at * height) / MARK_STEP), last)));
  return [...steps].sort((a, b) => a - b);
};

// The marks don't reach the rows, the viewport or the other parts, so a search renders only the marks; nor does the
// reserve, which only the content reads, so a streamed answer renders no row for it.
const MARK_KEYS = {
  marks: [],
  markSteps: [],
  turnMarks: [],
  turnFocused: [],
  turnCurrent: [],
  turnWindow: [],
  trackHeight: [],
  reserve: [],
};
const ROW_KEYS = {
  turnCurrent: [],
  turnWindow: [],
  marks: [],
  rows: [],
  size: [],
  following: [],
  newCount: [],
  jumpExiting: [],
  pending: [],
  reserve: [],
};

const outsideMarks = <Props extends object>() =>
  selects<ConversationState, ConversationApi, Props>(MARK_KEYS);

const outsideRows = <Props extends object>() => selects<ConversationState, ConversationApi, Props>(ROW_KEYS);

export const conversationPrimitive: ConversationPrimitive = definePrimitive({
  name: "kind-conversation",
  options: {
    messages: "value",
    labels: "value",
    role: "string",
    "aria-live": "string",
    ariaLive: "string",
    messageCount: "number",
    focusFallback: "value",
    virtualize: "boolean",
    estimateRowHeight: "number",
    estimateRow: "value",
    rowKey: "value",
    onRowsChange: "callback",
    onVisibleRangeChange: "callback",
    controller: "value",
    motion: "string",
    status: "string",
    error: "string",
    onRetry: "action",
    marks: "value",
    turnMarks: "value",
    activity: "value",
    positionKey: "string",
    positions: "value",
    turnStart: "value",
    minimapTurnStart: "value",
    turnPreview: "value",
    onLoadEarlier: "action",
    hasEarlier: "boolean",
    newSince: "number",
    minimap: "boolean",
  },
  state: (options: ConversationOptions): ConversationState => ({
    ...presentation(options),
    motion: options.motion ?? "auto",
    virtualize: options.virtualize ?? false,
    following: !savedAway(options),
    newCount: 0,
    jumpExiting: false,
    pending: false,
    loadingEarlier: false,
    errorAlert: false,
    ...seededRows(options),
    marks: options.marks ?? NO_MARKS,
    markSteps: NO_MARKS,
    turnMarks: options.turnMarks ?? NO_MARKS,
    turnFocused: undefined,
    turnCurrent: -1,
    turnWindow: 0,
    trackHeight: 0,
    reserve: 0,
  }),
  sync: presentation,
  controlled: ["following", "newCount"],
  api: (context): ConversationApi => {
    const { store } = context;
    const motion = inheritMotion(store, context.options);
    // The ticks in the rail's window, by value: arrow keys stop at its edge, and the window follows the focused tick.
    let shownTurns = new Set<string>();
    const turnFocus = createListFocus<ConversationState, MarkProps>(context, {
      slot: "turn-mark",
      key: "turnFocused",
      focusable: ({ key }) => shownTurns.has(key),
      fallback: () => context.element("viewport"),
    });
    let activity = context.options().activity;
    let follow = { following: store.get().following, newCount: 0, count: store.get().messageCount };
    // Rows up to this index have entered already, so a row that remounts (virtualized, or re-rendered) stays still.
    let newestEntered = follow.count - 1;
    let prepending = false;
    // From an `onLoadEarlier` call until a frame after it settles, since a host's render can land after its promise.
    let expectingEarlier = false;
    let reader: ConversationPosition | undefined;
    // The first and last messages' keys as an earlier load starts, to tell older messages from new ones that arrive
    // meanwhile. Without `rowKey`, keys are indexes, which can't tell, so any increase is taken as older messages.
    let edges: { first: string; last: string } | undefined;
    const addedAbove = (added: number) =>
      context.options().rowKey === undefined ||
      (edges !== undefined && keyOf(added) === edges.first && keyOf(added + follow.count - 1) === edges.last);
    let status = store.get().status;

    const apply = (next: typeof follow) => {
      if (next === follow) return;
      const wasFollowing = follow.following;
      const announced = !next.following && next.newCount > follow.newCount;
      follow = next;
      store.set({
        following: next.following,
        newCount: next.newCount,
        ...(next.following && !wasFollowing && context.element("jump") ? { jumpExiting: true } : {}),
      });
      if (announced) announce(newMessages(next.newCount), { priority: "polite" });
    };
    const stick = followStick(follow.following, () => follow, apply);

    const keyOf = (index: number) => context.options().rowKey?.(index) ?? String(index);
    // Rendered wherever the view is, with `virtualize`: the row holding focus, the host's kept row, a row being
    // restored, and the last row, which is the one that streams.
    let focused: number | undefined;
    let kept: number | undefined;
    let selectedStart: number | undefined;
    let selectedEnd: number | undefined;
    let resumeAfterSelection = false;
    // Whether the reader scrolled while a selection held the view still, and where the view was when it started.
    let scrolledDuringSelection = false;
    let selectionTop = 0;
    let restoring: { index: number; offset: number; scrolled: boolean; at: ConversationPosition } | undefined;
    let positionKey = context.options().positionKey;
    // A saved position held until the conversation has messages to restore it among.
    let waiting: ConversationPosition | undefined;
    // Messages that arrive in the frame a `positionKey` changes are that conversation's history, not new ones, as when
    // a host binds the next chat in two steps; a host that loads it later says so with `status`.
    let switched = false;
    let lastTop = 0;
    // The message that started the newest turn, held at the top of the view while its answer is shorter than the view.
    let anchor: number | undefined;
    // Measures the rows from the anchor on as the answer streams. Made before the stick connects, so it hears a resize
    // before the stick does and the end has already moved when the stick follows it.
    const turnRows = typeof ResizeObserver === "function" ? new ResizeObserver(() => fitTurn()) : undefined;
    // The content's top padding, which sits above the first row: rows' `start`s begin below it.
    let pad: number | undefined;
    const padding = () => {
      const content = context.element("content");
      if (content?.isConnected) pad = Number.parseFloat(getComputedStyle(content).paddingTop) || 0;
      return pad ?? 0;
    };

    let orderedRows: number[] | undefined;
    const range = frameRange(
      () => {
        const viewport = context.element("viewport");
        if (!viewport?.isConnected || status !== "ready") return null;
        const top = viewport.getBoundingClientRect().top + viewport.clientTop;
        const bottom = top + viewport.clientHeight;
        if (top === bottom) return null;
        if (store.get().virtualize) {
          let first: number | undefined;
          let last: number | undefined;
          for (const { index } of store.get().rows) {
            const rect = rowElements.get(index)?.getBoundingClientRect();
            if (!rect || rect.top >= bottom || rect.bottom <= top || !rect.height) continue;
            first ??= index;
            last = index;
          }
          return first !== undefined && last !== undefined ? visibleRange(first, last, keyOf) : null;
        }
        orderedRows ??= [...rowElements.keys()].sort((a, b) => a - b);
        const indices = orderedRows;
        const boundary = (edge: number, side: "top" | "bottom") => {
          let low = 0;
          let high = indices.length;
          while (low < high) {
            const middle = (low + high) >>> 1;
            const index = indices[middle];
            const rect = index === undefined ? undefined : rowElements.get(index)?.getBoundingClientRect();
            if (rect && (side === "top" ? rect.top < edge : rect.bottom <= edge)) low = middle + 1;
            else high = middle;
          }
          return low;
        };
        const first = boundary(top, "bottom");
        const last = boundary(bottom, "top") - 1;
        const firstIndex = indices[first];
        const lastIndex = indices[last];
        return first <= last && firstIndex !== undefined && lastIndex !== undefined
          ? visibleRange(firstIndex, lastIndex, keyOf)
          : null;
      },
      () => context.options().onVisibleRangeChange,
    );

    const virtual = createVirtualizer({
      count: () => context.options().messageCount ?? 0,
      estimate: (index) => estimateOf(context.options())(index),
      key: (index) => keyOf(index),
      keep: () => {
        const last = (context.options().messageCount ?? 0) - 1;
        const rows = [focused, kept, restoring?.index, anchor, last].filter(
          (index): index is number => index !== undefined && index >= 0,
        );
        if (selectedStart !== undefined && selectedEnd !== undefined)
          for (let index = selectedStart; index <= Math.min(last, selectedEnd); index++) rows.push(index);
        return rows;
      },
    });
    virtual.subscribe(() => {
      const rows = virtual.items();
      // The reserve goes with the rows' sizes, so the content's height and its room below change in one render.
      const reserve = reserveFor(rows);
      const changed = reserve !== undefined && reserve !== store.get().reserve;
      store.set({ rows, size: virtual.size(), ...(changed && { reserve }) });
      context.options().onRowsChange?.(rows);
      range.schedule();
      if (reserve !== undefined) settleTurn(reserve, changed);
    });

    const pendingRetry = createPendingAction(context, { state: "pending" });
    context.onDestroy(() => turnRows?.disconnect());

    const rowElements = new Map<number, HTMLElement>();
    // The minimap loads with its first part, so a conversation without one doesn't bundle it.
    let minimap: Minimap | undefined;
    let minimapLoad: Promise<Minimap | undefined> | undefined;
    context.onDestroy(() => minimap?.destroy());

    // The rail's current turn is read once a frame as the view scrolls, and only with turn marks.
    let turnFrame = 0;
    let railFocused = false;
    const placeWindow = () => {
      const state = store.get();
      const count = state.turnMarks.length;
      const focused =
        railFocused && state.turnFocused !== undefined
          ? state.turnMarks.indexOf(Number(state.turnFocused))
          : -1;
      const center = focused >= 0 ? focused : state.turnCurrent >= 0 ? state.turnCurrent : count - 1;
      const start = turnWindow(count, center);
      shownTurns = new Set(state.turnMarks.slice(start, start + TURN_WINDOW).map(String));
      if (start !== state.turnWindow) store.set({ turnWindow: start });
    };
    // The message at the middle of the view, or the last one while following.
    const middleRow = () => {
      const state = store.get();
      if (state.following) return state.messageCount - 1;
      const viewport = context.element("viewport");
      if (!viewport?.isConnected) return undefined;
      if (state.virtualize) {
        const middle = scrollTopOf(viewport) - padding() + viewport.clientHeight / 2;
        return (state.rows.find((row) => row.start + row.size > middle) ?? state.rows.at(-1))?.index;
      }
      const box = viewport.getBoundingClientRect();
      const middle = box.top + box.height / 2;
      const rows = [...rowElements].sort(([a], [b]) => a - b);
      return (rows.find(([, el]) => el.getBoundingClientRect().bottom > middle) ?? rows.at(-1))?.[0];
    };
    const readTurn = () => {
      turnFrame = 0;
      const turns = store.get().turnMarks;
      if (turns.length === 0) return;
      const index = middleRow();
      const current = index === undefined ? -1 : turnAt(turns, index);
      if (current !== store.get().turnCurrent) store.set({ turnCurrent: current });
      placeWindow();
    };
    const noteTurn = () => {
      if (turnFrame || store.get().turnMarks.length === 0) return;
      turnFrame = requestAnimationFrame(readTurn);
    };
    context.onDestroy(() => {
      if (turnFrame) cancelAnimationFrame(turnFrame);
    });

    // The tick's preview card loads with the minimap's chunk, on the first hover or focus.
    let preview: TurnCard | undefined;
    let chunk: Promise<typeof import("./minimap.js")> | undefined;
    const loadMinimapChunk = () => {
      chunk ??= import("./minimap.js").catch((error: unknown) => {
        chunk = undefined;
        throw error;
      });
      return chunk;
    };
    let previewFor: HTMLElement | undefined;
    context.onDestroy(() => preview?.close());
    const previewTurn = (
      el: HTMLElement,
      index: number | "leave" | "close",
      related?: EventTarget | null,
    ) => {
      if (index === "close") {
        previewFor = undefined;
        preview?.close();
        return;
      }
      if (index === "leave") {
        if (related instanceof Node && (el.contains(related) || preview?.contains(related))) return;
        previewFor = undefined;
        preview?.leave();
        return;
      }
      previewFor = el;
      loadMinimapChunk().then(
        ({ createTurnPreviewCard }) => {
          if (destroyed || previewFor !== el || !el.isConnected) return;
          const rail = el.parentElement;
          if (!rail) return;
          preview ??= createTurnPreviewCard(rail);
          preview.show(el, context.options().turnPreview?.(index));
        },
        () => {},
      );
    };

    // Room under the rows that puts the anchor at the top of the view while the view is at the end: the view's height
    // less what sits from the anchor's top to the last row's end, and the content's own padding. Rows share their
    // offset parent, and an offset leaves out the entrance's transform.
    // The reserve `rows` leave, or `undefined` while the anchor or the last row isn't laid out.
    const reserveFor = (rows: readonly VirtualItem[]) => {
      const viewport = context.element("viewport");
      const content = context.element("content");
      if (anchor === undefined || !viewport?.isConnected || !content) return undefined;
      const lastIndex = store.get().messageCount - 1;
      let below: number;
      if (store.get().virtualize) {
        // From the virtualizer's rows, whose sizes the content's height takes in the same render.
        const top = rows.find((row) => row.index === anchor);
        const last = rows.find((row) => row.index === lastIndex);
        if (!top || !last) return undefined;
        below = last.start + last.size - top.start;
      } else {
        const top = rowElements.get(anchor);
        const last = rowElements.get(lastIndex);
        if (!top || !last) return undefined;
        below = last.offsetTop + last.offsetHeight - top.offsetTop;
      }
      // The gap above the anchor is the content's padding, as its bottom padding less the reserve the page shows; the
      // top padding also holds the earlier part's room.
      const shown = Number.parseFloat(content.style.getPropertyValue("--kind-conversation-reserve")) || 0;
      const padding = 2 * (Number.parseFloat(getComputedStyle(content).paddingBottom) - shown);
      return Math.max(0, Math.round(viewport.clientHeight - below - padding));
    };
    // After the reserve changed: the end moved without the stick seeing the content resize when the rows' growth and
    // the reserve's shrinking land together. At 0 the answer passed the fold, and the conversation follows it again.
    const settleTurn = (reserve: number, changed: boolean) => {
      if (changed && store.get().following) stick.scrollToBottom({ behavior: "instant" });
      if (reserve === 0) endTurn();
    };
    const fitTurn = () => {
      const reserve = reserveFor(store.get().rows);
      if (reserve === undefined) return;
      const changed = reserve !== store.get().reserve;
      if (changed) store.set({ reserve });
      settleTurn(reserve, changed);
    };
    const watchTurn = () => {
      turnRows?.disconnect();
      if (anchor === undefined || !turnRows) return;
      const viewport = context.element("viewport");
      const content = context.element("content");
      if (viewport) turnRows.observe(viewport);
      // Virtualized, the virtualizer's sizes say when rows grow.
      if (store.get().virtualize) return;
      if (content) turnRows.observe(content);
      for (const [index, el] of rowElements) if (index >= anchor) turnRows.observe(el);
    };
    const endTurn = (clear = false) => {
      anchor = undefined;
      turnRows?.disconnect();
      if (clear && store.get().reserve !== 0) store.set({ reserve: 0 });
    };
    // The newest message among those just added that starts a turn becomes the anchor.
    const startTurn = (from: number, to: number) => {
      const { turnStart } = context.options();
      let index = to - 1;
      if (turnStart) while (index >= from && !turnStart(index)) index--;
      if (!turnStart || index < from) {
        fitTurn();
        return;
      }
      anchor = index;
      watchTurn();
      fitTurn();
      if (!store.get().following) stick.scrollToBottom({ behavior: "instant" });
    };
    const listeners = new Set<() => void>();
    let content: HTMLElement | undefined;
    let observer: MutationObserver | undefined;
    let resize: ResizeObserver | undefined;
    let rangeResize: ResizeObserver | undefined;
    const watchRange = () => {
      const viewport = context.element("viewport");
      if (!viewport || !context.options().onVisibleRangeChange) {
        rangeResize?.disconnect();
        rangeResize = undefined;
        range.reset();
        return;
      }
      if (!rangeResize) {
        rangeResize = new ResizeObserver(range.schedule);
        rangeResize.observe(viewport);
        if (content && !store.get().virtualize) rangeResize.observe(content);
      }
      range.schedule();
    };
    const notify = () => {
      for (const listener of [...listeners]) listener();
    };
    // Watches the content only while something listens.
    const watch = () => {
      observer?.disconnect();
      observer = undefined;
      if (!content || listeners.size === 0) return;
      observer = new MutationObserver(notify);
      observer.observe(content, { childList: true, subtree: true, characterData: true });
    };

    const placeMarks = () => {
      const { marks, trackHeight, virtualize, messageCount } = store.get();
      let positions: number[] = [];
      if (trackHeight > 0 && marks.length > 0) {
        // `createVirtualizer` has no offset for a row it hasn't rendered, so a virtualized mark sits at its index.
        if (virtualize) positions = marks.map((index) => index / Math.max(messageCount, 1));
        else {
          const box = content?.getBoundingClientRect();
          positions = marks.flatMap((index) => {
            const row = rowElements.get(index);
            return row && box && box.height > 0
              ? [(row.getBoundingClientRect().top - box.top) / box.height]
              : [];
          });
        }
      }
      const steps = positions.length > 0 ? markSteps(positions, trackHeight) : NO_MARKS;
      if (!sameNumbers(steps, store.get().markSteps)) store.set({ markSteps: steps });
    };
    let placed = { marks: store.get().marks, trackHeight: 0, messageCount: store.get().messageCount };
    store.subscribe(() => {
      const { marks, trackHeight, messageCount } = store.get();
      if (
        marks === placed.marks &&
        trackHeight === placed.trackHeight &&
        messageCount === placed.messageCount
      )
        return;
      placed = { marks, trackHeight, messageCount };
      placeMarks();
    });

    context.onOptions((options) => {
      if (options.motion === undefined) motion.resolve(options);
      const previousActivity = activity;
      activity = options.activity;
      if (
        activity &&
        previousActivity?.thread === activity.thread &&
        previousActivity.status !== activity.status
      ) {
        const wasRunning = isRunning(previousActivity.status);
        const running = isRunning(activity.status);
        // Message speaks a stop or a failure, and Composer's "Sending" stands for a response it started.
        const text =
          running && !wasRunning
            ? isSending()
              ? undefined
              : "Responding"
            : wasRunning && activity.status === "ready"
              ? "Response complete"
              : undefined;
        if (text) announce(text, { priority: "polite" });
      }
      const marks = options.marks ?? NO_MARKS;
      if (!sameNumbers(marks, store.get().marks)) store.set({ marks });
      const turns = options.turnMarks ?? NO_MARKS;
      if (!sameNumbers(turns, store.get().turnMarks)) {
        store.set({ turnMarks: turns });
        if (turns.length > 0) {
          placeWindow();
          noteTurn();
        } else preview?.close();
      }
      if (previewFor) preview?.refresh(options.turnPreview?.(Number(previewFor.dataset.turn)));
      const count = options.messageCount ?? 0;
      const next = statusOf(options);
      const loaded = next === "ready" && status !== "ready";
      if (next !== status) {
        status = next;
        pendingRetry.release();
        if (next === "error") store.set({ errorAlert: true });
        if (next !== "ready") endTurn(true);
      }
      if (options.positionKey !== positionKey) {
        // Another conversation in this one's place: save where the reader was, then bring back where they were in it.
        // The rows in state are still the old conversation's until the virtualizer reads the new count.
        save();
        positionKey = options.positionKey;
        waiting = undefined;
        switched = count === 0;
        if (switched)
          requestAnimationFrame(() => {
            switched = false;
          });
        focused = kept = undefined;
        selectedStart = selectedEnd = undefined;
        resumeAfterSelection = scrolledDuringSelection = false;
        endTurn(true);
        prepending = false;
        newestEntered = count - 1;
        follow = { ...follow, newCount: 0, count };
        store.set({ newCount: 0 });
        if (store.get().virtualize) {
          virtual.refresh();
          restore(saved(options));
        }
      } else if (count !== follow.count) {
        if (switched && count > 0) {
          switched = false;
          newestEntered = count - 1;
          follow = { ...follow, newCount: 0, count };
        } else if (
          prepending ||
          (expectingEarlier && count > follow.count && addedAbove(count - follow.count))
        ) {
          const added = count - follow.count;
          // Virtualized, the first message in view goes back to its place: rows added above render at the old scroll
          // position and measure before the view moves. It's found by index, since without `rowKey` its key is its
          // old index. Unvirtualized, the stick keeps the distance from the end, read before the rows grow.
          const at = store.get().virtualize ? position() : undefined;
          const was = at && store.get().rows.find((row) => row.key === at.key)?.index;
          reader = at && was !== undefined ? { ...at, key: keyOf(was + added) } : undefined;
          if (!prepending && !reader) stick.prepend();
          // Observed again, so a page that leaves the top in reach asks for the next once the rows are laid out.
          if (expectingEarlier && earlier) {
            earlier.observer.unobserve(earlier.el);
            earlier.observer.observe(earlier.el);
          }
          prepending = expectingEarlier = false;
          newestEntered += added;
          if (focused !== undefined) focused += added;
          if (kept !== undefined) kept += added;
          if (selectedStart !== undefined) selectedStart += added;
          if (selectedEnd !== undefined) selectedEnd += added;
          if (anchor !== undefined) anchor += added;
          follow = nextFollowState(follow, { type: "prepend", count });
        } else {
          const before = follow.count;
          if (expectingEarlier) edges = { first: keyOf(0), last: keyOf(count - 1) };
          newestEntered = Math.min(newestEntered, count - 1);
          apply(nextFollowState(follow, { type: "count", count }));
          if (anchor !== undefined && anchor >= count) endTurn(true);
          if (count > before && next === "ready" && !loaded) startTurn(before, count);
          else fitTurn();
        }
        if (store.get().virtualize) virtual.refresh();
        if (reader) restore({ ...reader, atEnd: false });
        reader = undefined;
      }
      // Messages that arrive while loading, or with the load, are history: they don't play the entrance.
      if (next !== "ready" || loaded) newestEntered = Math.max(newestEntered, count - 1);
      if (waiting && count > 0 && next === "ready") restore(waiting);
      watchRange();
    });

    const focusFallback = () => {
      const target = context.options().focusFallback;
      const fallback = typeof target === "function" ? target() : target;
      const viewport = context.element("viewport");
      if (
        fallback?.isConnected &&
        fallback !== viewport &&
        !fallback.closest(":disabled, [inert]") &&
        fallback.checkVisibility({ visibilityProperty: true })
      )
        return fallback;
      if (viewport?.isConnected) viewport.dataset.focusRecovered = "";
      return viewport;
    };
    const recovery = createFocusRecovery({ fallback: focusFallback });

    let focusedControl: HTMLElement | undefined;
    let stopTrackingControl: (() => void) | undefined;
    const trackControl = (el?: HTMLElement) => {
      if (el === focusedControl) return;
      stopTrackingControl?.();
      focusedControl = el;
      stopTrackingControl = undefined;
      if (!el || !content) return;
      const controlRecovery = createFocusRecovery({
        fallback: () => {
          if (content?.contains(el)) return undefined;
          // A component in the row may move focus itself (a Diff's question, a Change Review folding), a microtask
          // or two after the removal, so the conversation steps in a task later, and only if focus is still lost.
          setTimeout(() =>
            keepFocus(() => {
              const active = el.ownerDocument.activeElement;
              const lost = !active || active === el.ownerDocument.body || !active.isConnected;
              return lost ? focusFallback() : undefined;
            }),
          );
          return undefined;
        },
      });
      const unbind = controlRecovery.bind(el, { key: "", props: {} });
      // A row can stay mounted while the control that held focus is removed.
      const observer = new MutationObserver(() => {
        if (content?.contains(el)) return;
        focused = undefined;
        trackControl();
      });
      observer.observe(content, { childList: true, subtree: true });
      stopTrackingControl = () => {
        observer.disconnect();
        unbind();
      };
    };

    const rowOf = (target: EventTarget | null) => {
      if (!(target instanceof Node)) return undefined;
      for (const [index, el] of rowElements) if (el.contains(target)) return index;
      return undefined;
    };

    const position = (): ConversationPosition | undefined => {
      const viewport = context.element("viewport");
      const live = viewport?.isConnected ? viewport : undefined;
      const atEnd = store.get().following;
      if (store.get().virtualize) {
        const top = live ? scrollTopOf(live) - padding() : lastTop - (pad ?? 0);
        const at = firstInView(store.get().rows, top);
        return at && { ...at, atEnd };
      }
      if (!live) return undefined;
      const top = live.getBoundingClientRect().top;
      const rows = [...rowElements].sort(([a], [b]) => a - b);
      const [index, row] =
        rows.find(([, el]) => el.getBoundingClientRect().bottom > top) ?? rows.at(-1) ?? [];
      if (index === undefined || !row) return undefined;
      return { key: keyOf(index), offset: top - row.getBoundingClientRect().top, atEnd };
    };

    // Unvirtualized, the rows already show the next conversation when its options arrive, so only a virtualized
    // conversation saves on its own.
    const save = () => {
      const { positions } = context.options();
      if (!positions || positionKey === undefined || !store.get().virtualize) return;
      // A restore still on its way saves where it's going: the view isn't there yet, as when React's StrictMode unbinds
      // the viewport right after its first bind.
      const at = waiting ?? restoring?.at ?? position();
      if (at) positions.set(positionKey, at);
    };

    // Runs again as the rows render, until the restored row is in the page; then writes the offset within it once.
    const settle = () => {
      const target = restoring;
      const viewport = context.element("viewport");
      if (!target || !viewport?.isConnected) return;
      if (!store.get().virtualize) {
        const row = rowElements.get(target.index);
        if (!row) return;
        restoring = undefined;
        const into = row.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
        scrollViewTo(viewport, scrollTopOf(viewport) + into + target.offset);
        return;
      }
      if (!target.scrolled) {
        // `scrollToIndex` stops at the rendered height, so it waits for the rows' height to be in the page.
        const content = context.element("content");
        if (!content || content.offsetHeight < virtual.size()) return;
        target.scrolled = true;
        virtual.scrollToIndex(target.index, { align: "start", behavior: "instant" });
      }
      // Once the rows `scrollToIndex` brought in are rendered and measured, the virtualizer keeps the row in place as
      // the rows above it measure, so the offset goes back once. Written sooner, among rows not yet measured, it drifts.
      if (!virtual.items().every((row) => rowElements.has(row.index))) return;
      restoring = undefined;
      const start = virtual.items().find((row) => row.index === target.index)?.start;
      if (start !== undefined) scrollViewTo(viewport, start + padding() + target.offset);
      virtual.refresh();
    };

    let settling = false;
    const scheduleSettle = () => {
      if (settling) return;
      settling = true;
      queueMicrotask(() => {
        settling = false;
        settle();
      });
    };

    const restore = (at: ConversationPosition | undefined) => {
      restoring = undefined;
      waiting = undefined;
      const count = context.options().messageCount ?? 0;
      if (at && !at.atEnd && (count === 0 || status !== "ready")) {
        waiting = at;
        stick.release();
        return;
      }
      const index = at && !at.atEnd ? indexOfKey(at.key, count, keyOf) : -1;
      if (!at || index === -1) {
        stick.scrollToBottom({ behavior: "instant" });
        return;
      }
      stick.release();
      restoring = { index, offset: at.offset, scrolled: false, at };
      if (store.get().virtualize) virtual.refresh();
      scheduleSettle();
    };

    // Rows added above with `controller.prepend()` can grow again after UI SDK's stick-to-bottom kept their first height,
    // as Web Components rows do once their parts bind: its own correction's scroll event takes the rows' new places as
    // where they were. So the row the reader was on is held where it was until the rows stop growing, the reader scrolls
    // or half a second passes, so a reply streaming below doesn't keep it measuring.
    let held:
      | {
          row: HTMLElement;
          top: number;
          observer: ResizeObserver;
          frame: number;
          cap: ReturnType<typeof setTimeout>;
        }
      | undefined;
    const unhold = () => {
      if (!held) return;
      held.observer.disconnect();
      cancelAnimationFrame(held.frame);
      clearTimeout(held.cap);
      held = undefined;
    };
    context.onDestroy(unhold);
    const holdReader = () => {
      unhold();
      const viewport = context.element("viewport");
      const content = context.element("content");
      if (!viewport || !content) return;
      const view = viewport.getBoundingClientRect().top;
      const [, row] =
        [...rowElements]
          .sort(([a], [b]) => a - b)
          .find(([, el]) => el.getBoundingClientRect().bottom > view) ?? [];
      if (!row) return;
      const keep = () => {
        if (!held) return;
        const moved = held.row.getBoundingClientRect().top - viewport.getBoundingClientRect().top - held.top;
        if (Math.abs(moved) >= 1) scrollViewTo(viewport, scrollTopOf(viewport) + moved);
        // Held until two frames pass with nothing growing.
        cancelAnimationFrame(held.frame);
        held.frame = requestAnimationFrame(() => {
          if (held) held.frame = requestAnimationFrame(unhold);
        });
      };
      held = {
        row,
        top: row.getBoundingClientRect().top - view,
        observer: new ResizeObserver(keep),
        frame: 0,
        cap: setTimeout(unhold, 500),
      };
      held.observer.observe(content);
      keep();
    };

    // Asks for older messages while the earlier part sits within a view's height above the view.
    let earlierNear = false;
    let earlier: { observer: IntersectionObserver; el: HTMLElement } | undefined;
    let destroyed = false;
    context.onDestroy(() => {
      destroyed = true;
    });
    const loadEarlier = () => {
      const { onLoadEarlier } = context.options();
      const state = store.get();
      if (!onLoadEarlier || !earlierNear || !state.hasEarlier || state.loadingEarlier) return;
      if (state.status !== "ready" || state.messageCount === 0) return;
      expectingEarlier = true;
      edges = { first: keyOf(0), last: keyOf(state.messageCount - 1) };
      store.set({ loadingEarlier: true });
      let result: unknown;
      try {
        result = onLoadEarlier();
      } catch (error) {
        result = Promise.reject(error);
      }
      const settle = () => {
        if (destroyed) return;
        store.set({ loadingEarlier: false });
        requestAnimationFrame(() => {
          expectingEarlier = false;
        });
      };
      Promise.resolve(result).then(settle, settle);
    };

    const retry = (event?: Event) => {
      const { onRetry } = context.options();
      if (!onRetry) return;
      const reason = event ? "retry-press" : "imperative";
      pendingRetry.run(() => onRetry({ reason, source: actionSource(event, reason) }));
    };

    return {
      turnFocus,
      previewTurn,
      noteRailFocus: (within) => {
        railFocused = within;
        placeWindow();
      },
      scrollToEnd: () => {
        const instant = resolveMotion(store.get().motion, prefersReduced()) !== "full";
        stick.scrollToBottom({ behavior: instant ? "instant" : "smooth" });
      },
      prepend: () => {
        prepending = true;
        if (store.get().virtualize) return;
        stick.prepend();
        holdReader();
      },
      isFollowing: () => store.get().following,
      getRows: () => store.get().rows,
      scrollToIndex: (index) => {
        // A row that isn't rendered is jumped to: the rows a smooth scroll passes measure on the way and move it.
        const near = !store.get().virtualize || rowElements.has(index);
        const behavior =
          near && resolveMotion(store.get().motion, prefersReduced()) === "full" ? "smooth" : "instant";
        stick.release();
        if (store.get().virtualize) virtual.scrollToIndex(index, { align: "center", behavior });
        else rowElements.get(index)?.scrollIntoView({ block: "center", behavior });
      },
      rowElement: (index) => rowElements.get(index),
      position,
      restore,
      // Read when the virtualizer next lays out, as the view scrolls; a row in view needs nothing until then.
      keepRow: (index) => {
        kept = index;
      },
      noteFocus: (event) => {
        if (event.type === "focusin") {
          focused = rowOf(event.target);
          trackControl(event.target instanceof HTMLElement ? event.target : undefined);
          return;
        }
        if (rowOf(event.relatedTarget) === undefined) focused = undefined;
        const control = focusedControl;
        if (control)
          queueMicrotask(() => {
            if (focusedControl === control && control.ownerDocument.activeElement !== control) trackControl();
          });
      },
      bindSelection: (el) =>
        bindConversationSelection(el, rowElements, (start, end) => {
          if (start === selectedStart && end === selectedEnd) return;
          if (selectedStart === undefined && start !== undefined) {
            resumeAfterSelection = stick.get().following;
            scrolledDuringSelection = false;
            selectionTop = scrollTopOf(el);
            if (resumeAfterSelection) stick.release();
          }
          selectedStart = start;
          selectedEnd = end;
          if (start === undefined) {
            // The answer may have grown below meanwhile, so the view follows again unless the reader moved it.
            if (resumeAfterSelection && !scrolledDuringSelection)
              stick.scrollToBottom({ behavior: "instant" });
            resumeAfterSelection = false;
          }
          if (store.get().virtualize) virtual.refresh();
        }),
      bindMotion: motion.bind,
      bindPosition: () => {
        if (savedAway(context.options())) restore(saved(context.options()));
        watchRange();
        return () => {
          save();
          rangeResize?.disconnect();
          rangeResize = undefined;
          range.reset();
        };
      },
      noteScroll: () => {
        // Read only for `positionKey`, a selection or the minimap, so a conversation that has none reads no layout as
        // it scrolls; the minimap reads once a frame.
        const viewport = context.element("viewport");
        if (!viewport) return;
        range.schedule();
        minimap?.view();
        noteTurn();
        if (resumeAfterSelection && !scrolledDuringSelection && scrollTopOf(viewport) < selectionTop - 1)
          scrolledDuringSelection = true;
        if (positionKey === undefined) return;
        lastTop = scrollTopOf(viewport);
        if (pad === undefined) padding();
      },
      noteUserScroll: () => {
        unhold();
        if (resumeAfterSelection) scrolledDuringSelection = true;
      },
      observe: (listener) => {
        listeners.add(listener);
        if (!observer) watch();
        return () => {
          listeners.delete(listener);
          if (listeners.size === 0) watch();
        };
      },
      stick,
      virtual,
      recovery,
      bindRow: (el, index) => {
        rowElements.set(index, el);
        orderedRows = undefined;
        if (context.element("viewport")) range.schedule();
        if (anchor !== undefined && index >= anchor) {
          if (!store.get().virtualize) turnRows?.observe(el);
          fitTurn();
        }
        // A row can bind after its element went in, which the content's observer saw before it.
        notify();
        if (restoring) scheduleSettle();
        // A React row binds before its root takes the options that added it, so a load is known a microtask later.
        queueMicrotask(() => {
          if (index <= newestEntered) return;
          newestEntered = index;
          void enter(el, "fade-up", { motion: store.get().motion });
        });
        return () => {
          if (rowElements.get(index) === el) rowElements.delete(index);
          orderedRows = undefined;
          if (context.element("viewport")) range.schedule();
          turnRows?.unobserve(el);
          notify();
        };
      },
      bindContent: (el) => {
        content = el;
        if (!store.get().virtualize) rangeResize?.observe(el);
        range.schedule();
        watch();
        if (resize && !store.get().virtualize) resize.observe(el);
        // A restore waits for the rows' height to be in the page. It settles in the next frame: scrolling from inside
        // the observer's callback renders rows that resize the content again before the callback returns.
        let frame = 0;
        const sized = store.get().virtualize
          ? new ResizeObserver(() => {
              range.schedule();
              if (!restoring || frame) return;
              frame = requestAnimationFrame(() => {
                frame = 0;
                settle();
              });
            })
          : undefined;
        sized?.observe(el);
        return () => {
          cancelAnimationFrame(frame);
          sized?.disconnect();
          rangeResize?.unobserve(el);
          trackControl();
          content = undefined;
          watch();
        };
      },
      bindEarlier: (el) => {
        // A React part binds before the viewport around it does.
        const viewport = el.closest<HTMLElement>('[data-slot="kind-conversation-viewport"]');
        if (typeof IntersectionObserver !== "function" || !viewport) return () => {};
        // The top edge reaches a view's height above the view, so loading starts before the reader gets there.
        const observer = new IntersectionObserver(
          ([entry]) => {
            earlierNear = entry?.isIntersecting ?? false;
            loadEarlier();
          },
          { root: viewport, rootMargin: "100% 0px 0px 0px" },
        );
        observer.observe(el);
        earlier = { observer, el };
        return () => {
          observer.disconnect();
          if (earlier?.el === el) earlier = undefined;
          earlierNear = false;
        };
      },
      bindMinimap: (el) => {
        let unbind: (() => void) | undefined;
        let bound = true;
        minimapLoad ??= import("./minimap.js").then(
          ({ createMinimap }) => {
            // Destroyed while it loaded: subscribing now would outlive the conversation.
            if (destroyed) return undefined;
            minimap = createMinimap({
              context,
              estimate: estimateOf,
              virtual,
              stick,
              padding,
              scrollTopOf,
              rowElements,
              focus: { definePrimitive: defineUiSdkPrimitive, createRovingFocus },
            });
            return minimap;
          },
          // A chunk that failed to load is asked for again by the next bind.
          () => {
            minimapLoad = undefined;
            return undefined;
          },
        );
        void minimapLoad.then((loaded) => {
          if (bound && loaded) unbind = loaded.bind(el);
        });
        return () => {
          bound = false;
          unbind?.();
        };
      },
      pressMinimap: (event) => minimap?.press(event),
      bindMarks: (el) => {
        const measure = () => {
          store.set({ trackHeight: el.clientHeight });
          if (!store.get().virtualize) placeMarks();
        };
        const observer = new ResizeObserver(measure);
        resize = observer;
        observer.observe(el);
        // Unvirtualized marks sit at their rows, which move as the content grows.
        if (!store.get().virtualize && content) observer.observe(content);
        return () => {
          observer.disconnect();
          if (resize === observer) resize = undefined;
          store.set({ trackHeight: 0 });
        };
      },
      get retry() {
        const { canRetry, pending, status } = store.get();
        return canRetry && status === "error" && !pending ? retry : undefined;
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      roles: conversationRoles,
      role: (state) => state.role,
      selects: outsideMarks(),
      attrs: (state) => ({
        "aria-live": state.role === "none" || state.role === "presentation" ? undefined : state.live,
        "data-following": state.following ? "" : undefined,
        "data-virtualize": state.virtualize ? "" : undefined,
        "data-status": state.status === "ready" ? undefined : state.status,
        [MOTION_SCOPE]: state.ownMotion,
      }),
      bind: (el, { api }) => api.bindMotion(el),
    }),
    viewport: slot<ScrollViewportProps>({
      props: scrollViewportProps,
      selects: outsideMarks(),
      // A tab stop, so the keyboard can scroll it in every browser, as UI SDK Scroll Area's viewport is.
      focus: "tab-stop",
      attrs: (state, { props }) => ({
        tabindex: scrollTabIndex(props),
        "data-following": state.following ? "" : undefined,
      }),
      on: {
        blur: (_event, { el }) => {
          if (el) delete el.dataset.focusRecovered;
        },
        scroll: (_event, { api }) => api.noteScroll(),
        wheel: (_event, { api }) => api.noteUserScroll(),
        touchmove: (_event, { api }) => api.noteUserScroll(),
        keydown: (event, { api }) => {
          if (SCROLL_KEYS.has(event.key) && !event.shiftKey) api.noteUserScroll();
        },
      },
      bind: (el, { api, store }) => {
        const disconnectStick = api.stick.connect(el);
        const disconnectVirtual = store.get().virtualize ? api.virtual.connect(el) : undefined;
        const unbindSelection = api.bindSelection(el);
        const unbindPosition = api.bindPosition();
        return () => {
          delete el.dataset.focusRecovered;
          unbindPosition();
          unbindSelection();
          disconnectVirtual?.();
          disconnectStick();
        };
      },
    }),
    content: slot<BaseSlotProps, { rows: readonly VirtualItem[] }>({
      selects: selects<ConversationState, ConversationApi, BaseSlotProps>({
        marks: [],
        markSteps: [],
        turnMarks: [],
        turnFocused: [],
        turnCurrent: [],
        turnWindow: [],
        trackHeight: [],
      }),
      state: (state) => ({ rows: state.rows }),
      attrs: (state) => ({
        "data-virtualize": state.virtualize ? "" : undefined,
        "data-status": state.status === "ready" ? undefined : state.status,
        "data-empty": isEmpty(state) ? "" : undefined,
        "data-earlier": showsEarlier(state) ? "" : undefined,
        style: css({
          "--kind-conversation-size": state.virtualize ? `${state.size}px` : undefined,
          "--kind-conversation-reserve": state.reserve > 0 ? `${state.reserve}px` : undefined,
        }),
      }),
      on: {
        focusin: (event, { api }) => api.noteFocus(event as FocusEvent),
        focusout: (event, { api }) => api.noteFocus(event as FocusEvent),
      },
      bind: (el, { api }) => api.bindContent(el),
    }),
    row: slot<RowProps>({
      props: { value: "string", index: "number" },
      selects: outsideMarks(),
      attrs: (state, { props }) => {
        const start = state.virtualize
          ? state.rows.find((row) => row.index === props.index)?.start
          : undefined;
        return {
          "data-virtualize": state.virtualize ? "" : undefined,
          // The last message shows its actions without a hover.
          "data-last": props.index === state.messageCount - 1 ? "" : undefined,
          style: css({ "--kind-conversation-row-start": start === undefined ? undefined : `${start}px` }),
        };
      },
      bind: (el, part) => {
        const { api, props, store } = part;
        const unbindRow = api.bindRow(el, props.index);
        const unmeasure = store.get().virtualize ? api.virtual.measure(props.index, el) : undefined;
        const unbindRecovery = api.recovery.bind(el, part);
        return () => {
          unbindRow();
          unmeasure?.();
          unbindRecovery();
        };
      },
    }),
    jump: slot({
      selects: outsideMarks(),
      role: "button",
      focus: "native",
      press: ({ api }) => api.scrollToEnd(),
      present: (state) => !state.following || state.jumpExiting,
      attrs: (state) => ({
        type: "button",
        "aria-label":
          state.newCount > 0 ? `Jump to latest, ${newMessages(state.newCount)}` : "Jump to latest",
        // `announce` reads the count once; the log would read the button's text again.
        "aria-live": "off",
        "data-kind-button": "secondary",
      }),
      bind: (el, part) => {
        const { store } = part;
        const motion = () => ({ motion: store.get().motion });
        let leaving = false;
        const render = () => {
          const { following, newCount } = store.get();
          const text = newCount > 0 ? newMessages(newCount) : "Jump to latest";
          if (el.textContent !== text) el.textContent = text;
          if (following === leaving) return;
          leaving = following;
          if (!leaving) {
            void enter(el, "fade-up", motion());
            return;
          }
          exit(el, "fade-up", motion()).then(
            () => store.set({ jumpExiting: false }),
            () => {},
          );
        };
        void enter(el, "fade-up", motion());
        render();
        const unsubscribe = store.subscribe(render);
        const unbindRecovery = part.api.recovery.bind(el, part);
        return () => {
          unsubscribe();
          unbindRecovery();
        };
      },
    }),
    empty: slot({ present: isEmpty }),
    "empty-title": slot({}),
    "empty-description": slot({}),
    skeleton: slot({
      present: (state) => state.status === "loading",
      attrs: (state) => ({ "aria-hidden": "true", "data-motion": state.motion }),
    }),
    loading: slot({
      role: "status",
      present: (state) => state.status === "loading",
    }),
    error: slot({
      // An error the page loaded with is a status; one that appears later is an alert.
      role: (state) => (state.errorAlert ? "alert" : "status"),
      roles: ["alert", "status"],
      present: (state) => state.status === "error",
    }),
    "error-icon": slot({
      attrs: (state) => ({
        "aria-hidden": "true",
        "data-status-mark": "",
        "data-status": "error",
        "data-motion": state.motion,
      }),
    }),
    "error-text": slot<BaseSlotProps, { error: string }>({
      state: (state) => ({ error: state.error ?? "" }),
    }),
    retry: slot<BaseSlotProps, { retrying: boolean }>({
      role: "button",
      focus: "native",
      press: ({ api }, event) => api.retry?.(event),
      present: (state) => state.status === "error" && state.canRetry,
      state: (state) => ({ retrying: state.pending }),
      attrs: (state) => ({
        type: "button",
        "aria-disabled": state.pending ? "true" : undefined,
        "data-pending": state.pending ? "" : undefined,
        "data-kind-button": "secondary",
      }),
      bind: (el, part) => part.api.recovery.bind(el, part),
    }),
    earlier: slot<BaseSlotProps, { label: string }>({
      role: "status",
      selects: outsideMarks(),
      present: showsEarlier,
      state: (state) => ({ label: earlierLabel(state) }),
      attrs: (state) => ({
        "data-state": state.loadingEarlier ? "loading" : state.hasEarlier ? undefined : "end",
      }),
      bind: (el, { api }) => api.bindEarlier(el),
    }),
    "new-since": slot<{ index: number }>({
      props: { index: "number" },
      selects: outsideMarks(),
      present: (state, { props }) => state.newSince === props.index && state.messageCount > props.index,
    }),
    marks: slot<BaseSlotProps, { marks: readonly number[]; turns: readonly number[]; minimap: boolean }>({
      selects: outsideRows(),
      state: (state) => ({ marks: state.markSteps, turns: state.turnMarks, minimap: state.minimap }),
      bind: (el, { api }) => api.bindMarks(el),
    }),
    mark: slot<MarkProps>({
      props: { value: "string" },
      selects: selects<ConversationState, ConversationApi, MarkProps>({
        marks: [],
        markSteps: [],
        turnCurrent: [],
        turnWindow: [],
        rows: [],
        size: [],
        following: [],
        newCount: [],
        jumpExiting: [],
        pending: [],
        reserve: [],
      }),
      // An empty mark is skipped by screen readers, so it needs no `aria-hidden` (a write for each new mark on web).
      attrs: (state, { props }) => ({
        style: css({
          "--kind-conversation-mark":
            state.trackHeight > 0 ? String((Number(props.value) * MARK_STEP) / state.trackHeight) : undefined,
        }),
      }),
    }),
    "turn-rail": slot({
      role: "group",
      present: (state) => state.turnMarks.length > 0,
      attrs: (state) => ({
        "aria-label": "Conversation turns",
        "data-motion": state.motion,
      }),
      on: {
        focusin: (_event, { api }) => api.noteRailFocus(true),
        focusout: (event, { api, el }) => {
          const next = (event as FocusEvent).relatedTarget;
          if (!(next instanceof Node && el?.contains(next))) api.noteRailFocus(false);
        },
      },
    }),
    minimap: slot({
      selects: selects<ConversationState, ConversationApi, BaseSlotProps>({
        marks: [],
        markSteps: [],
        turnMarks: [],
        turnFocused: [],
        turnCurrent: [],
        turnWindow: [],
        trackHeight: [],
        rows: [],
        size: [],
        following: [],
        newCount: [],
        jumpExiting: [],
        pending: [],
        reserve: [],
        messageCount: [],
        loadingEarlier: [],
      }),
      present: (state) => state.minimap,
      role: "toolbar",
      keys: { none: "The turn buttons handle navigation." },
      attrs: () => ({ "aria-label": "Conversation turns", "aria-orientation": "vertical" }),
      on: {
        pointerdown: (event, { api }) => api.pressMinimap(event as PointerEvent),
      },
      bind: (el, { api }) => api.bindMinimap(el),
    }),
    "turn-mark": slot<TurnMarkProps>({
      props: { value: "string", ordinal: "number" },
      role: "button",
      focus: "roving",
      attrs: (state, part) => {
        const position = part.props.ordinal - 1;
        const start = state.turnWindow;
        const shown = position >= start && position < start + TURN_WINDOW;
        const current =
          position === (state.turnCurrent >= 0 ? state.turnCurrent : state.turnMarks.length - 1);
        return {
          type: "button",
          "aria-label": `Turn ${part.props.ordinal}`,
          "aria-current": current ? "true" : undefined,
          "data-turn": part.props.value,
          "data-current": current ? "" : undefined,
          // The window's first and last ticks fade when more turns lie past them.
          "data-edge":
            shown &&
            ((position === start && start > 0) ||
              (position === start + TURN_WINDOW - 1 && position < state.turnMarks.length - 1))
              ? ""
              : undefined,
          hidden: shown ? undefined : "",
          tabindex: part.api.turnFocus.roving.tabIndex(state, part),
        };
      },
      press: ({ api, el, props }) => {
        if (el) api.previewTurn(el, "close");
        api.scrollToIndex(Number(props.value));
      },
      on: {
        keydown: (event, { api, el }) => {
          if (!el) return;
          if ((event as KeyboardEvent).key === "Escape") api.previewTurn(el, "close");
          api.turnFocus.roving.keydown(event, el);
        },
        pointerenter: (_event, { api, el, props }) => {
          if (el) api.previewTurn(el, Number(props.value));
        },
        pointerleave: (event, { api, el }) => {
          if (el) api.previewTurn(el, "leave", (event as PointerEvent).relatedTarget);
        },
        focusin: (_event, { api, el, props }) => {
          if (el?.matches(":focus-visible")) api.previewTurn(el, Number(props.value));
        },
        focusout: (event, { api, el }) => {
          if (el) api.previewTurn(el, "leave", (event as FocusEvent).relatedTarget);
        },
      },
      bind: (el, part) => {
        const unbind = part.api.turnFocus.roving.bind(el, part);
        const recover = part.api.turnFocus.recovery.bind(el, part);
        return () => {
          unbind();
          recover();
        };
      },
    }),
  }),
  agent: { actions: ["scrollToEnd", "retry"] },
});
