import {
  animateIn,
  animateOut,
  announce,
  type ChangeDetails,
  createFocusRecovery,
  createStickToBottom,
  createVirtualizer,
  css,
  dispatch,
  type FocusRecovery,
  type SlotDefinition,
  selects,
  type VirtualItem,
} from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import type { ResizableLayoutChangeReason, ResizableSize } from "@ui-sdk/core/resizable";
import type { Approval, StepStatus } from "../../types/index.js";
import { type AnsiLine, type AnsiLines, type AnsiSpan, createAnsiLines } from "../ansi.js";
import { approvalMark, isActionable } from "../approval.js";
import {
  type ApprovalPartOptions,
  type ApprovalPartState,
  type ApprovalState,
  approvalPart,
} from "../approval-part.js";
import { createCopy } from "../clipboard.js";
import { hearComposed } from "../composed-events.js";
import { definePrimitive } from "../define-primitive.js";
import { memo } from "../memo.js";
import { type LabelOptions, type Translate, translatorFor } from "../messages.js";
import { resolveMotion } from "../motion/presets.js";
import { type ScrollViewportProps, scrollTabIndex, scrollViewportProps } from "../scroll-viewport.js";
import { type StepApi, stepAnnouncement } from "../step/base.js";
import { type LazyStepOptions, type LazyStepState, lazyStepBase } from "../step/lazy.js";
import { durationLabel } from "../time.js";
import { WORDS } from "../words.js";
import { TERMINAL_MESSAGES, type TerminalMessages } from "./messages.js";

/** What copied the output: the copy button, or a call to the api or an agent. */
export type TerminalCopyReason = "copy-press" | "imperative";

/** Why the output's height changed: a drag, a key, a double-click on the grip, or the bounds as the page resized. */
export type TerminalResizeReason = ResizableLayoutChangeReason;

export type TerminalOutputStatus = "ready" | "loading" | "error" | "truncated";

export type TerminalOptions = LabelOptions<TerminalMessages> &
  Omit<LazyStepOptions, "status" | "label"> &
  Omit<ApprovalPartOptions, "approveLabel"> & {
    /**
     * The approve button's label.
     * @default "Run"
     */
    approveLabel?: string;
    /**
     * The command that ran, shown as the title. With a `label`, the label is the title and the command shows after a
     * prompt above the output.
     * @default ""
     */
    command?: string;
    /**
     * Everything the command printed so far, ANSI escapes included. Pass the whole output on each update: when it
     * continues the last one, only the new text is parsed. To cap a long output, drop whole lines from its start.
     * @default ""
     */
    output?: string;
    /**
     * The state of the host's output fetch, independent of the command's exit status.
     * @default "ready"
     */
    outputStatus?: TerminalOutputStatus;
    /** The message to show when `outputStatus` is `"error"`. */
    outputError?: string;
    /**
     * Adds a resize grip below the default output viewport. Read once at mount.
     * @default false
     */
    resizable?: boolean;
    /**
     * The output's height in pixels as the grip mounts, such as the one `onOutputHeightChange` last reported, so a
     * terminal that mounts again keeps the height a person chose. Only with `resizable`.
     */
    outputHeight?: number;
    /** Called with the output's height in pixels once a person finishes resizing it. Keep it for `outputHeight`. */
    onOutputHeightChange?: (height: number, details: ChangeDetails<TerminalResizeReason>) => void;
    /** The command's exit code, once it has finished. A code other than 0 shows as "Exit N" before the duration. */
    exitCode?: number;
    /**
     * A request to approve the command before it runs. While it waits, the title asks "Run <command>?" in full, the
     * meta reads "Waiting for approval" and the choices sit under it; once decided, the outcome takes their place and
     * the output grows below it.
     */
    approval?: Approval;
    /**
     * Defaults to `complete` for an `exitCode` of 0 and `error` for any other code. Without one: `awaiting-input`
     * while the approval waits on a decision, `cancelled` once it's denied, expired or cancelled, else `running`.
     */
    status?: StepStatus;
    /** Replaces the title, which is the command, and names the run in announcements. */
    label?: string;
    /** Called before the output is copied, without its escapes. Cancel it to copy something else yourself. */
    onCopy?: (output: string, details: ChangeDetails<TerminalCopyReason>) => void;
  };

export type TerminalState = LazyStepState &
  ApprovalState & {
    /** Reads a message from the `labels`, the `messages`, then the English default. */
    t: Translate<TerminalMessages>;
    /** The `label`, else the command. */
    title: string;
    /** The `command` option. */
    command: string;
    /** The `exitCode` option. */
    exitCode: number | undefined;
    resizable: boolean;
    /** The `outputHeight` option. */
    outputHeight: number | undefined;
    /** The duration as "6 sec", or empty without `durationSeconds`. */
    duration: string;
    /** Whether the approval waits on a decision: the block can't close and the output doesn't show. */
    waiting: boolean;
    /** Whether the approval was denied, expired or cancelled, so the command never ran. */
    declined: boolean;
    /** The header's words: "Waiting for approval", nothing for a command that never ran, else the duration. */
    meta: string;
    /** Parses the output as it grows. */
    ansi: AnsiLines;
    /** The output's lines. While the output grows, only the last ones change. */
    lines: readonly AnsiLine[];
    outputStatus: TerminalOutputStatus;
    outputMessage: string;
    /** Whether the output scrolls to new lines. Set by `createStickToBottom`; in the agent snapshot. */
    following: boolean;
    /** Whether Jump to latest is still animating out after following resumed. */
    jumpExiting: boolean;
    /** The lines to render, from `createVirtualizer`. */
    rows: readonly VirtualItem[];
    /** The height of every line together, in pixels. */
    size: number;
    /** Whether the output shows any text, so there's something to copy. */
    hasOutput: boolean;
    /** True for 2 s after the output is copied. */
    copied: boolean;
  };

/** The output panel's starting size and the commit handler the resize part hands its Resizable. */
export type TerminalResizeState = {
  defaultSize: ResizableSize;
  /** Names the grip. */
  label: string;
  onLayoutCommit: (
    layout: number[],
    details: { reason: TerminalResizeReason; event?: Event | undefined },
  ) => void;
};

/** The Confirmation the approval part renders. */
export type TerminalApprovalState = ApprovalPartState;

export type TerminalApi = StepApi & {
  /**
   * Copies the output without its escapes, and resolves with whether the clipboard write went through. Only while
   * there's output.
   */
  readonly copy: ((event?: Event) => Promise<boolean>) | undefined;
  /** Scrolls to the newest line and follows new output again. */
  scrollToEnd: () => void;
  /** Follows the viewport's end and picks the lines in view. Called by the viewport slot. */
  bindViewport: (el: HTMLElement) => () => void;
  /** Measures a rendered line. Called by the line slot. */
  measureLine: (index: number, el: HTMLElement) => () => void;
  /** Moves focus to the viewport when Jump to latest leaves with it. */
  recovery: FocusRecovery;
  /** Hands the approval part its Confirmation's props. Called by the approval slot. */
  approvalState: (state: TerminalState) => TerminalApprovalState;
  /** Hands the resize part its Resizable's props. Called by the resize slot. */
  resizeState: (state: TerminalState) => TerminalResizeState;
  /** Reports the output's height once a resize ends. Called by the resize slot. */
  bindResize: (el: HTMLElement) => () => void;
  /** The title as pieces, odd ones code: "Run ", "npm test", "?" while the approval waits. Called by the title slot. */
  titleSpans: (state: TerminalState) => readonly string[];
};

// `value` keys the part, so each line's element is measured at its own index. React's `TerminalLine` sets it.
type LineProps = { index: number; value?: string };

type TerminalSlot<
  Props extends object = BaseSlotProps,
  Public extends object = Record<never, never>,
> = SlotDefinition<TerminalState, TerminalApi, Props, Public>;

type TerminalSlots = {
  root: TerminalSlot;
  trigger: TerminalSlot;
  icon: TerminalSlot;
  title: TerminalSlot<BaseSlotProps, { title: string; spans: readonly string[] }>;
  exit: TerminalSlot<BaseSlotProps, { text: string }>;
  meta: TerminalSlot<BaseSlotProps, { duration: string; text: string }>;
  approval: TerminalSlot<BaseSlotProps, TerminalApprovalState>;
  content: TerminalSlot;
  command: TerminalSlot<BaseSlotProps, { command: string }>;
  copy: TerminalSlot;
  resize: TerminalSlot<BaseSlotProps, TerminalResizeState>;
  "output-status": TerminalSlot<BaseSlotProps, { text: string }>;
  viewport: TerminalSlot<ScrollViewportProps & BaseSlotProps>;
  output: TerminalSlot<BaseSlotProps, { rows: readonly VirtualItem[] }>;
  line: TerminalSlot<LineProps & BaseSlotProps, { spans: readonly AnsiSpan[] }>;
  jump: TerminalSlot<BaseSlotProps, { label: string }>;
};

// Named explicitly because the inferred type references UI SDK types that no public entry exports (TS2742).
export type TerminalPrimitive = ReturnType<
  typeof definePrimitive<TerminalOptions, TerminalState, TerminalApi, TerminalSlots>
>;

// Waits on a person, or on the host to record their decision.
const waits = (approval: Approval | undefined) => isActionable(approval) || approval?.state === "submitting";

// Denied, expired or cancelled: the command never ran.
const declines = (approval: Approval | undefined) =>
  approval?.state === "expired" || approval?.state === "cancelled" || approval?.decision?.approved === false;

const base = lazyStepBase<TerminalState, TerminalApi, TerminalOptions>({
  kind: "terminal",
  status: ({ exitCode, approval }) => {
    if (exitCode !== undefined) return exitCode === 0 ? "complete" : "error";
    if (waits(approval)) return "awaiting-input";
    return declines(approval) ? "cancelled" : "running";
  },
  announcement: (status, title, state) => {
    if (status === "error" && state.exitCode)
      return state.t("failed", { title, code: String(state.exitCode) });
    // The Confirmation announces a command that never ran: "Denied", "Expired before a decision".
    if (state.declined) return undefined;
    return stepAnnouncement(status, title);
  },
});

// A code between the pieces, so `{command}` can sit anywhere in a translation.
const COMMAND = "\u0000";
const questionSpans = (command: string, t: Translate<TerminalMessages>) => {
  if (!command) return [t("runThisCommand")];
  const [before = "", after = ""] = t("runCommand", { command: COMMAND }).split(COMMAND);
  return [before, command, after];
};
const question = (command: string, t: Translate<TerminalMessages>) => {
  const [before, code, after] = questionSpans(command, t);
  return code === undefined ? (before ?? "") : `${before}\`${code}\`${after}`;
};

const presentation = (options: TerminalOptions) => {
  const { command = "", label, exitCode, durationSeconds, approval, outputStatus = "ready" } = options;
  const waiting = waits(approval);
  const declined = declines(approval);
  const duration = durationLabel(durationSeconds);
  const t = translatorFor(TERMINAL_MESSAGES, options);
  return {
    t,
    title: label ?? command,
    command,
    exitCode,
    outputHeight: options.outputHeight,
    duration,
    waiting,
    declined,
    meta: waiting ? WORDS.waiting : declined ? "" : duration,
    outputStatus,
    outputMessage:
      outputStatus === "loading"
        ? t("loadingOutput")
        : outputStatus === "error"
          ? options.outputError?.trim() || t("outputError")
          : outputStatus === "truncated"
            ? t("outputTruncated")
            : "",
    ...approvalPart.presentation(approval, options),
    // On a Terminal the approve verb is Run (Wave 7 spec §2.1).
    approveLabel: options.approveLabel ?? t("run"),
  };
};

// No output while the command waits or never ran, unless the host passed some.
const showsOutput = (state: TerminalState) =>
  state.outputStatus === "truncated" ||
  (state.outputStatus !== "loading" &&
    state.outputStatus !== "error" &&
    (state.hasOutput || !(state.waiting || state.declined)));

const canCopyOutput = (state: TerminalState) => state.hasOutput && showsOutput(state);

const hasText = (lines: readonly AnsiLine[]) => lines.length > 1 || (lines[0]?.spans.length ?? 0) > 0;

// Until the viewport binds and the virtualizer measures, the first screenful of lines at a guessed height, so server
// markup shows the output and hydrating it moves nothing: 16 lines of 20px fill the default `--kind-terminal-max-height`.
const LINE_HEIGHT_GUESS = 20;
const firstRows = (lines: readonly AnsiLine[]): VirtualItem[] =>
  lines.slice(0, 16).map((_, index) => ({
    index,
    key: String(index),
    start: index * LINE_HEIGHT_GUESS,
    size: LINE_HEIGHT_GUESS,
  }));

const byIndex = ({ props }: { props: LineProps }) => [String(props.index)];

// A line hears only about its own entry and its own place, so a chunk reaches only the lines it changed.
const ownLine = selects<TerminalState, TerminalApi, LineProps>({
  // `createAnsiLines` keeps every line but the last ones while the output grows, and replaces them all when it
  // starts over, so the changed lines run from the end back to the first one kept.
  lines: {
    values: byIndex,
    moved: (before, after, notify) => {
      for (let i = Math.max(before.length, after.length) - 1; i >= 0 && before[i] !== after[i]; i--) {
        notify(String(i));
      }
    },
  },
  rows: {
    values: byIndex,
    moved: (before, after, notify) => {
      const starts = new Map(before.map((row) => [row.index, row.start]));
      for (const row of after) if (starts.get(row.index) !== row.start) notify(String(row.index));
    },
  },
  size: [],
  following: [],
  jumpExiting: [],
  hasOutput: [],
  copied: [],
});

// The parts around the output read neither the lines nor where they sit, so new output reaches only the output and
// line parts.
const outsideOutput = selects<TerminalState, TerminalApi, BaseSlotProps>({ lines: [], rows: [], size: [] });

export const terminalPrimitive: TerminalPrimitive = definePrimitive<
  TerminalOptions,
  TerminalState,
  TerminalApi,
  TerminalSlots
>({
  name: "kind-terminal",
  ...base,
  options: {
    ...base.options,
    ...approvalPart.options,
    command: "string",
    output: "value",
    outputStatus: "string",
    outputError: "string",
    resizable: "boolean",
    outputHeight: "number",
    exitCode: "number",
    approval: "value",
    messages: "value",
    labels: "value",
    onCopy: "callback",
    onOutputHeightChange: "callback",
  },
  state: (options) => {
    const ansi = createAnsiLines();
    const lines = ansi.update(options.output ?? "");
    return {
      ...base.state(options),
      ...presentation(options),
      resizable: options.resizable ?? false,
      ansi,
      lines,
      following: true,
      jumpExiting: false,
      rows: firstRows(lines),
      size: lines.length * LINE_HEIGHT_GUESS,
      hasOutput: hasText(lines),
      copied: false,
    };
  },
  // `output` reaches state through the parser in `api`, which keeps what it parsed before.
  sync: (options) => ({ ...base.sync(options), ...presentation(options) }),
  controlled: [...base.controlled, "following"],
  api: (context) => {
    const { store } = context;
    const copy = createCopy(context);
    // Read from the viewport as it binds, so a line that doesn't wrap measures what it was guessed at.
    let lineHeight = LINE_HEIGHT_GUESS;

    const stick = createStickToBottom({
      onChange: ({ following }) => {
        if (following === store.get().following) return;
        store.set({ following, ...(following && context.element("jump") ? { jumpExiting: true } : {}) });
      },
    });
    const virtual = createVirtualizer({
      count: () => store.get().lines.length,
      estimate: () => lineHeight,
    });
    virtual.subscribe(() => store.set({ rows: virtual.items(), size: virtual.size() }));

    context.onOptions((options) => {
      const { ansi, lines } = store.get();
      const next = ansi.update(options.output ?? "");
      if (next === lines) return;
      store.set({ lines: next, hasOutput: hasText(next) });
      // Fewer lines, or a new first line among several, means the output started over: its measured heights are stale.
      if (next.length < lines.length || (lines.length > 1 && next[0] !== lines[0])) virtual.reset();
      // The virtualizer lays out again once its count changes. Its scroll listener and ResizeObserver keep where the
      // viewport sits current, so `refresh()` reading the viewport again on every new line would only add layout reads.
      else if (next.length !== lines.length) store.set({ rows: virtual.items(), size: virtual.size() });
    });

    const step = base.api(context);
    let outputMessage = store.get().outputMessage;
    store.subscribe(() => {
      const state = store.get();
      if (outputMessage === state.outputMessage) return;
      outputMessage = state.outputMessage;
      if (state.open) announce(outputMessage);
    });
    // The same array while its pieces hold, so the title part renders only when its words change.
    let panel: HTMLElement | null = null;
    const commit = (details: { reason: TerminalResizeReason; event?: Event | undefined }) => {
      const height = panel && Math.round(panel.getBoundingClientRect().height);
      const { reason, event } = details;
      if (height) dispatch(context, "onOutputHeightChange", height, event ? { reason, event } : { reason });
    };
    const resizeState = memo(
      (outputHeight: number | undefined, label: string): TerminalResizeState => ({
        defaultSize: outputHeight && outputHeight > 0 ? `${outputHeight}px` : 50,
        label,
        onLayoutCommit: (_layout, details) => commit(details),
      }),
    );
    const spans = memo(
      (
        waiting: boolean,
        title: string,
        command: string,
        t: Translate<TerminalMessages>,
      ): readonly string[] => (waiting ? questionSpans(command, t) : [title]),
    );
    // The block can't close while its approval waits (Wave 7 spec §8).
    const holds = (open: boolean) => !open && store.get().open && store.get().waiting;

    return {
      ...step,
      setOpen: (open, cause) => !holds(open) && step.setOpen(open, cause),
      collapse: () => !holds(false) && step.collapse(),
      toggle: (event) => !holds(!store.get().open) && step.toggle(event),
      approvalState: approvalPart.approvalState<TerminalState>(context, {
        question: (state) => question(state.command, state.t),
      }),
      resizeState: ({ outputHeight, t }) => resizeState(outputHeight, t("resizeOutput")),
      bindResize: (el) => {
        panel = el.querySelector<HTMLElement>("[data-terminal-resize-panel]");
        // Web Components report the commit as a composed event; the frameworks call `onLayoutCommit`.
        const unhear = hearComposed(el, {
          layoutcommit: (detail, event) => {
            const { reason } = detail as { reason: TerminalResizeReason };
            commit({ reason, event });
          },
        });
        return () => {
          unhear();
          panel = null;
        };
      },
      titleSpans: ({ waiting, title, command, t }) => spans(waiting, title, command, t),
      get copy() {
        if (!canCopyOutput(store.get())) return undefined;
        return async (event?: Event) => {
          const text = store.get().ansi.text();
          const details = event
            ? { reason: "copy-press" as const, event }
            : { reason: "imperative" as const };
          if (dispatch(context, "onCopy", text, details)) return false;
          return copy(text);
        };
      },
      scrollToEnd: () => {
        const reduced =
          typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
        stick.scrollToBottom({
          behavior: resolveMotion(store.get().motion, reduced) === "full" ? "smooth" : "instant",
        });
      },
      bindViewport: (el) => {
        lineHeight = Number.parseFloat(getComputedStyle(el).lineHeight) || lineHeight;
        const disconnectStick = stick.connect(el);
        const disconnectVirtual = virtual.connect(el);
        return () => {
          disconnectVirtual();
          disconnectStick();
        };
      },
      measureLine: (index, el) => virtual.measure(index, el),
      recovery: createFocusRecovery({
        fallback: () =>
          (showsOutput(store.get()) && context.element("viewport")) || context.element("trigger"),
      }),
    };
  },
  slots: (slot) => {
    const { root, trigger, icon, title, meta, content } = base.slots(slot);
    return {
      root: slot({ ...root, selects: outsideOutput }),
      trigger: slot({
        ...trigger,
        selects: outsideOutput,
        attrs: (state, part) => ({
          ...trigger.attrs?.(state, part),
          "aria-disabled": state.waiting && state.open ? "true" : undefined,
        }),
      }),
      // A command that never ran says why: a slash when denied, a clock when expired (Wave 7 spec §2.1 Marks).
      icon: slot({
        ...icon,
        selects: outsideOutput,
        attrs: (state, part) => ({
          ...icon.attrs?.(state, part),
          "data-status":
            state.status === "cancelled" && state.declined ? approvalMark(state.approval) : state.status,
        }),
      }),
      title: slot<BaseSlotProps, { title: string; spans: readonly string[] }>({
        ...title,
        selects: outsideOutput,
        state: (state, { api }) => ({ title: state.title, spans: api.titleSpans(state) }),
        // The command is literal code, so only it is mono; a `label` or the question reads as words.
        attrs: (state, part) => ({
          ...title.attrs?.(state, part),
          "data-command": !state.waiting && state.title === state.command ? "" : undefined,
          "data-question": state.waiting ? "" : undefined,
        }),
      }),
      // The result is said once, in the header: "Exit 1 · 6 sec" (Wave 7 spec §20.5).
      exit: slot<BaseSlotProps, { text: string }>({
        selects: outsideOutput,
        present: (state) => state.exitCode !== undefined && state.exitCode !== 0,
        state: (state) => ({ text: state.t("exit", { code: String(state.exitCode) }) }),
        attrs: () => ({ "data-exit": "failure" }),
      }),
      meta: slot<BaseSlotProps, { duration: string; text: string }>({
        ...meta,
        selects: outsideOutput,
        state: (state) => ({ duration: state.duration, text: state.meta }),
      }),
      // Under the header, outside the content, so a request shows while the step is closed and the outcome stays.
      approval: slot<BaseSlotProps, TerminalApprovalState>({
        ...approvalPart.slot<TerminalState, TerminalApi>(),
        selects: outsideOutput,
      }),
      content: slot({ ...content, selects: outsideOutput }),
      // The title is the command unless a `label` replaced it, so the command shows here only then.
      command: slot<BaseSlotProps, { command: string }>({
        selects: outsideOutput,
        present: (state) => state.command !== "" && state.title !== state.command,
        state: (state) => ({ command: state.command }),
      }),
      copy: slot({
        selects: outsideOutput,
        role: "button",
        focus: "native",
        present: canCopyOutput,
        bind: (el, part) => part.api.recovery.bind(el, part),
        press: ({ api }, event) => void api.copy?.(event),
        attrs: (state) => ({
          type: "button",
          "aria-label": state.t("copyOutput"),
          "data-kind-icon-button": "",
          "data-kind-button": "secondary",
          "data-kind-size": "sm",
          "data-copied": state.copied ? "" : undefined,
        }),
      }),
      resize: slot<BaseSlotProps, TerminalResizeState>({
        selects: outsideOutput,
        present: (state) => state.resizable && showsOutput(state),
        state: (state, { api }) => api.resizeState(state),
        bind: (el, part) => {
          const { api } = part;
          const unbind = api.bindResize(el);
          const recover = api.recovery.bind(el, part);
          const panel = el.querySelector("[data-terminal-resize-panel]");
          let frame = 0;
          let height: number | undefined;
          const observer = new ResizeObserver(([entry]) => {
            height = entry?.borderBoxSize[0]?.blockSize;
            if (!height || frame) return;
            frame = requestAnimationFrame(() => {
              frame = 0;
              if (!height) return;
              const size = `${height}px`;
              if (el.style.getPropertyValue("--kind-terminal-output-height") !== size)
                el.style.setProperty("--kind-terminal-output-height", size);
            });
          });
          if (panel) observer.observe(panel, { box: "border-box" });
          return () => {
            observer.disconnect();
            cancelAnimationFrame(frame);
            recover();
            unbind();
          };
        },
      }),
      "output-status": slot<BaseSlotProps, { text: string }>({
        selects: outsideOutput,
        role: "status",
        present: (state) => state.outputMessage !== "",
        state: (state) => ({ text: state.outputMessage }),
        attrs: (state) => ({ "data-output-status": state.outputStatus, "aria-live": "off" }),
      }),
      viewport: slot<ScrollViewportProps>({
        props: scrollViewportProps,
        selects: outsideOutput,
        present: showsOutput,
        role: "log",
        // A tab stop, so the keyboard can scroll it, as UI SDK Scroll Area's viewport is.
        focus: "tab-stop",
        attrs: (state, { props }) => ({
          tabindex: scrollTabIndex(props),
          "aria-label": state.title ? state.t("titledOutput", { title: state.title }) : state.t("output"),
          // The run's outcome is announced; its lines aren't.
          "aria-live": "off",
          "data-following": state.following ? "" : undefined,
        }),
        bind: (el, part) => {
          const recover = part.api.recovery.bind(el, part);
          const unbind = part.api.bindViewport(el);
          return () => {
            recover();
            unbind();
          };
        },
      }),
      output: slot<BaseSlotProps, { rows: readonly VirtualItem[] }>({
        selects: selects<TerminalState, TerminalApi, BaseSlotProps>({ lines: [] }),
        state: (state) => ({ rows: state.rows }),
        attrs: (state) => ({ style: css({ "--kind-terminal-size": `${state.size}px` }) }),
      }),
      line: slot<LineProps, { spans: readonly AnsiSpan[] }>({
        props: { index: "number", value: "string" },
        selects: ownLine,
        state: (state, { props }) => ({ spans: state.lines[props.index]?.spans ?? [] }),
        attrs: (state, { props }) => {
          const start = state.rows.find((row) => row.index === props.index)?.start;
          return {
            // A line that ends gets a new object as the next one starts, so the line that was last hears it.
            "data-last": props.index === state.lines.length - 1 ? "" : undefined,
            style: css({ "--kind-terminal-line-start": start === undefined ? undefined : `${start}px` }),
          };
        },
        bind: (el, { api, props }) => api.measureLine(props.index, el),
      }),
      jump: slot({
        selects: outsideOutput,
        role: "button",
        focus: "native",
        press: ({ api }) => api.scrollToEnd(),
        present: (state) => showsOutput(state) && (!state.following || state.jumpExiting),
        state: (state) => ({ label: state.t("jumpToLatest") }),
        attrs: (state) => ({ type: "button", "data-motion": state.motion }),
        // Enters and leaves through CSS on UI SDK's `data-starting-style` and `data-ending-style`.
        bind: (el, part) => {
          const { api, store } = part;
          let leaving = false;
          // Unbound as it starts leaving, while it still holds focus, so focus moves to the viewport before the
          // exit makes it inert.
          let unbindRecovery = api.recovery.bind(el, part);
          let stop = animateIn(el);
          const follow = () => {
            const { following } = store.get();
            if (following === leaving) return;
            leaving = following;
            stop();
            if (!leaving) {
              unbindRecovery = api.recovery.bind(el, part);
              stop = animateIn(el);
              return;
            }
            unbindRecovery();
            unbindRecovery = () => {};
            stop = animateOut(el, () => store.set({ jumpExiting: false }));
          };
          // It may bind while following resumed and it's still leaving, as when a web element is put back.
          follow();
          const unsubscribe = store.subscribe(follow);
          return () => {
            unsubscribe();
            stop();
            unbindRecovery();
          };
        },
      }),
    };
  },
  agent: { actions: ["expand", "collapse", "copy"] },
});
