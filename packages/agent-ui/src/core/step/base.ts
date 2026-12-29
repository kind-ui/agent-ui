import {
  announce,
  bindPanel,
  type ChangeDetails,
  createChange,
  css,
  hiddenAttrs,
  openAttrs,
  type PrimitiveContext,
  type SlotFactory,
} from "@ui-sdk/core";
import type { StepStatus } from "../../types/index.js";
import type { MotionMode } from "../motion/index.js";
import { inheritMotion, MOTION_SCOPE } from "../motion/scope.js";
import { pauseOffscreen } from "../offscreen.js";
import {
  NOT_STALLED,
  STALLED_OPTIONS,
  type StalledOptions,
  type StalledState,
  stalledText,
  watchStalled,
} from "../stalled.js";
import { durationLabel, instant } from "../time.js";
import { everySecond } from "../today.js";
import { type NextOpenInput, nextOpen, type StepAutoOpen } from "./auto-open.js";

export type StepOpenChangeReason = "trigger-press" | "find-in-page" | "imperative" | "auto";

export type StepOptions = StalledOptions & {
  /**
   * What the step is doing. The icon shows it.
   * @default "pending"
   */
  status?: StepStatus;
  /** Written as `data-kind`, for styling by step type. */
  kind?: string;
  /** Names the step in announcements. Defaults to the title part's text. */
  label?: string;
  /** Whether the content shows. Passing it controls it: change it in `onOpenChange`. */
  open?: boolean;
  /**
   * Whether the content shows at first, when `open` isn't passed. Defaults to open while `status` is `running` or
   * `awaiting-input`, unless `autoOpen` is `"never"`.
   */
  defaultOpen?: boolean;
  /** Called when the step opens or closes, with what caused it. */
  onOpenChange?: (open: boolean, details: ChangeDetails<StepOpenChangeReason>) => void;
  /**
   * With `"running"`, the step opens while running or awaiting input and closes on completion, until someone
   * toggles it. With `"never"`, only a person or your code opens it.
   * @default "running"
   */
  autoOpen?: StepAutoOpen;
  /** Written as `--kind-step-duration`. */
  durationSeconds?: number;
  /** When the work started, as an ISO 8601 date-time. Shows elapsed time in the meta part while running. */
  startedAt?: string;
  /**
   * `"auto"` follows `prefers-reduced-motion`. Left out, the step takes the `motion` of the nearest element around
   * it with a `data-kind-motion` attribute, which a Conversation or a step with its own `motion` writes, so the rows
   * inside follow it.
   * @default "auto"
   */
  motion?: MotionMode;
};

export type StepState = StalledState & {
  open: boolean;
  status: StepStatus;
  kind: string | undefined;
  durationSeconds: number | undefined;
  startedAt: number | undefined;
  /** Elapsed time in 15-second steps from 15 s, the trigger's description while running; the meta shows each second. */
  elapsed: string | undefined;
  /** The `motion` option, else the nearest scope's once the root binds, else `"auto"`. */
  motion: MotionMode;
  /** Internal: the `motion` option, which the root writes as `data-kind-motion` for the rows inside. */
  ownMotion: MotionMode | undefined;
  userToggled: boolean;
  exiting: boolean;
  /** Names the root while it has no title part: the `label`, else the component's own, else its title in words. */
  stepLabel: string | undefined;
  /** Whether the root bound without a title part, so `aria-labelledby` would name nothing. */
  untitled: boolean;
};

type Cause = { reason?: StepOpenChangeReason; event?: Event | undefined };

export type StepApi = {
  /** The current open state; the owner's `open` when controlled. */
  isOpen: () => boolean;
  /** Opens or closes the step. Returns whether the change was accepted. */
  setOpen: (open: boolean, cause?: Cause) => boolean;
  /** Opens the step. Returns whether the change was accepted. */
  expand: () => boolean;
  /** Closes the step. Returns whether the change was accepted. */
  collapse: () => boolean;
  /** Opens a closed step and closes an open one, as the trigger does. Returns whether the change was accepted. */
  toggle: (event?: Event) => boolean;
  /** The trigger's element, where focus goes when the content closes with focus inside. Called by the content slot. */
  trigger: () => HTMLElement | undefined;
  /** Follows `lastActivityAt` while running. Bound by the root. */
  bindStalled: () => () => void;
  /** Internal: writes the elapsed time into the meta's `data-elapsed` while it's mounted. */
  bindElapsed: (el: HTMLElement) => () => void;
  /** Internal: notes whether a title part names the root. Called by the root and title slots. */
  bindTitle: (title: boolean) => () => void;
  /** Internal: follows the `motion` of the scope around the root while the step sets none. Bound by the root. */
  bindMotion: (el: HTMLElement) => () => void;
};

export type StepBaseConfig<State extends StepState = StepState, Options extends StepOptions = StepOptions> = {
  /** `data-kind` when the host passes no `kind`. */
  kind?: string;
  /** The status when the host passes no `status`, like one read from the component's own data. Else `"pending"`. */
  status?: (options: Options) => StepStatus;
  /**
   * Replaces `stepAnnouncement`, with the state the new options make. Called on a status change, once the step has
   * a title (`label` or the title part's text). Returning `undefined` keeps the step quiet.
   */
  announcement?: (status: StepStatus, title: string, state: State) => string | undefined;
  /** Replaces `nextOpen`: whether the step is open after a status change. */
  nextOpen?: (input: NextOpenInput, options: Options) => boolean;
  /** Names the root when no title part is rendered. Else the `label`. */
  label?: (options: Options) => string | undefined;
};

const OUTCOMES: Partial<Record<StepStatus, string>> = {
  "awaiting-input": "needs input",
  complete: "complete",
  error: "failed",
  cancelled: "cancelled",
};

/** What a step announces when it reaches `status`, or `undefined` for a status that isn't announced. */
export const stepAnnouncement = (status: StepStatus, title: string): string | undefined => {
  const outcome = OUTCOMES[status];
  return outcome && `${title} ${outcome}`;
};

export type StepPanelOptions = {
  isOpen(): boolean;
  /** Whether the panel is closing and still shown while its exit plays. */
  isExiting(): boolean;
  motion(): MotionMode;
  /** Find in page matched hidden text: open the panel. */
  reveal(event: Event): void;
  /** The button that controls the panel, where focus goes when it closes with focus inside. */
  trigger(): HTMLElement | undefined;
  /** Calls `listener` whenever the open, exiting or motion state may have changed. */
  subscribe(listener: () => void): () => void;
  /** Called once the panel has finished closing: after its exit, or at once without one. */
  exited(): void;
};

/**
 * A step's collapsible content: findable while closed, and sized through `--kind-step-content-height`, which
 * `step.css` animates. It opens without animating when it mounts open, under `motion="none"`, or for find in page.
 */
/**
 * Holds transitions on `el` and inside it (`data-mounting`, read by `step.css`) through its first two frames. Web
 * parts get their attributes as each connects, and a style read meanwhile (UI SDK's panel and Scroll Area measure as
 * they bind) sees the later ones bare, so their colors would fade in from the browser's. Called by root and row binds.
 */
export const holdTransitions = (el: Element): (() => void) => {
  el.setAttribute("data-mounting", "");
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => el.removeAttribute("data-mounting"));
  });
  return () => {
    cancelAnimationFrame(frame);
    el.removeAttribute("data-mounting");
  };
};

/**
 * Starts the transitions an opening panel's starting style holds back now rather than in the frame after the press,
 * which UI SDK waits for, so the row moves in the first frame the browser draws. UI SDK has measured the panel by
 * then, which brought its style up to date with the starting style, so removing it starts every transition from
 * there; each starts at the current frame's time, so the next frame already shows it under way.
 */
const startOpening = (el: HTMLElement) => {
  if (!el.hasAttribute("data-starting-style")) return;
  el.removeAttribute("data-starting-style");
  const now = el.ownerDocument.timeline?.currentTime;
  const clock = el.ownerDocument.defaultView?.performance.now();
  if (typeof now !== "number" || clock === undefined) return;
  // The timeline moves only on frames, so it lags the press by up to a frame plus the press's own work, and after an
  // idle spell by much more. Starting no earlier than a frame before now keeps the transition from skipping ahead.
  const start = Math.max(now, clock - 16);
  for (const animation of el.getAnimations?.() ?? [])
    if (animation.pending && "transitionProperty" in animation) animation.startTime = start;
};

export const bindStepPanel = (el: HTMLElement, options: StepPanelOptions): (() => void) => {
  // A panel that mounts in the update that closes its step has no exit to play, as when its content arrives with
  // the step's completion; left exiting, it would stay shown.
  if (!options.isOpen() && options.isExiting()) options.exited();
  let opening: "mount" | "instant" | "animate" = options.isOpen() ? "mount" : "animate";
  let animating = false;
  return bindPanel(el, {
    size: (panel, height) => panel.style.setProperty("--kind-step-content-height", height),
    isOpen: options.isOpen,
    isExiting: options.isExiting,
    isFindable: () => true,
    opening: () => {
      const current = options.motion() === "none" ? "instant" : opening;
      opening = "animate";
      animating = current === "animate";
      return current;
    },
    reveal: (event) => {
      opening = "instant";
      options.reveal(event);
    },
    trigger: options.trigger,
    // UI SDK opens the panel in its listener, so the transition starts right after it.
    subscribe: (listener) =>
      options.subscribe(() => {
        listener();
        if (!animating) return;
        animating = false;
        startOpening(el);
      }),
    settled: () => {},
    exited: options.exited,
  });
};

/**
 * Everything but the name of Step and every Step-based component (spec §5): options, state, the api, the seven
 * slots and the agent actions, each spread into the component's own `definePrimitive`. A component with its own
 * state overrides `state` and `sync`, spreading `base.state(options)` and `base.sync(options)` into them.
 */
/** A component's own title without its code marks, as its title part would read. */
const titleWords = (state: StepState) => {
  const { title } = state as { title?: unknown };
  return typeof title === "string" ? title.replaceAll("`", "") || undefined : undefined;
};

export const stepBase = <
  State extends StepState = StepState,
  Api extends StepApi = StepApi,
  Options extends StepOptions = StepOptions,
>({
  kind,
  announcement = stepAnnouncement,
  status: defaultStatus = () => "pending",
  nextOpen: openAfter = nextOpen,
  label: labelOf = (options) => options.label,
}: StepBaseConfig<State, Options> = {}) => {
  const statusOf = (options: Options) => options.status ?? defaultStatus(options);
  const startedAt = (value: string | undefined) => (value ? instant(value)?.getTime() : undefined);
  const presentation = (options: Options) => ({
    status: statusOf(options),
    kind: options.kind ?? kind,
    durationSeconds: options.durationSeconds,
    startedAt: startedAt(options.startedAt),
    ownMotion: options.motion,
    stepLabel: labelOf(options),
  });
  return {
    options: {
      status: "string",
      kind: "string",
      label: "string",
      open: "boolean",
      defaultOpen: "boolean",
      onOpenChange: "callback",
      autoOpen: "string",
      durationSeconds: "number",
      startedAt: "string",
      motion: "string",
      ...STALLED_OPTIONS,
    } as const,
    state: (options: Options): StepState => {
      const status = statusOf(options);
      const autoOpened =
        options.autoOpen !== "never" && (status === "running" || status === "awaiting-input");
      return {
        ...presentation(options),
        motion: options.motion ?? "auto",
        open: options.open ?? options.defaultOpen ?? autoOpened,
        userToggled: false,
        exiting: false,
        untitled: false,
        elapsed: undefined,
        ...NOT_STALLED,
      };
    },
    // Typed on `State`, so a component's own `sync` can spread it.
    sync: (options: Options) =>
      ({
        ...presentation(options),
        ...(options.motion === undefined ? {} : { motion: options.motion }),
        ...(options.open === undefined ? {} : { open: options.open }),
      }) as Partial<State>,
    controlled: ["open", "status"] as ("open" | "status")[],
    api: (context: PrimitiveContext<Options, StepState, string>): StepApi => {
      // `createChange` reads open change reasons from the options type, which a generic `Options` hides.
      const change = createChange(context as PrimitiveContext<StepOptions, StepState, string>);
      let prevStatus = context.store.get().status;
      let wasOpen = context.store.get().open;
      const stalledInput = (options: Options) => ({
        running: statusOf(options) === "running",
        lastActivityAt: options.lastActivityAt,
        stalledAfter: options.stalledAfter,
      });
      const stalled = watchStalled(context.store, () => stalledInput(context.options()));
      const motion = inheritMotion(context.store, context.options);
      // Written on the element rather than through state, so a tick renders nothing and the primitive doesn't bundle
      // UI SDK's `live` writer for one attribute.
      let meta: HTMLElement | undefined;
      let start: string | undefined;
      let since: number | undefined;
      let stopClock: (() => void) | undefined;
      // Screen readers get the time from the trigger's description, which changes only every 15 seconds.
      const describe = (elapsed: string | undefined) => {
        if (context.store.get().elapsed !== elapsed) context.store.set({ elapsed });
      };
      const tick = () => {
        const now = Date.now();
        if (since === undefined || now < since) {
          meta?.removeAttribute("data-elapsed");
          describe(undefined);
          return;
        }
        const seconds = Math.floor((now - since) / 1000);
        meta?.setAttribute("data-elapsed", durationLabel(seconds));
        describe(seconds < 15 ? undefined : durationLabel(seconds - (seconds % 15)));
      };
      const updateElapsed = (options: Options) => {
        if (!meta) return;
        const next = statusOf(options) === "running" ? options.startedAt : undefined;
        if (next === start) return;
        start = next;
        since = startedAt(next);
        if (since === undefined) {
          stopClock?.();
          stopClock = undefined;
        } else {
          stopClock ??= everySecond(tick);
        }
        tick();
      };

      const setOpen = (open: boolean, { reason = "imperative", event }: Cause = {}) => {
        const auto = reason === "auto";
        const changed = change(
          "open",
          open,
          auto ? { reason, source: "programmatic" } : event ? { reason, event } : { reason },
        );
        // Spec §5: only a person or agent toggling stops auto behavior, not a host write.
        if (changed && !auto && reason !== "imperative") context.store.set({ userToggled: true });
        return changed;
      };
      let rooted = false;
      // A microtask later, so a title part that binds after the root still counts.
      const checkTitle = () =>
        queueMicrotask(() => {
          if (!rooted) return;
          const untitled = !context.element("title");
          if (untitled !== context.store.get().untitled) context.store.set({ untitled });
        });
      const toggledBy = (changed: boolean) => {
        if (changed) context.store.set({ userToggled: true });
        return changed;
      };

      context.store.subscribe(() => {
        const { open } = context.store.get();
        if (open === wasOpen) return;
        wasOpen = open;
        if (!open) context.store.set({ exiting: true });
      });

      context.onOptions((options, synced) => {
        if (options.motion === undefined) motion.resolve(options);
        stalled.check(stalledInput(options));
        updateElapsed(options);
        const status = statusOf(options);
        if (status === prevStatus) return;
        const { open, userToggled } = context.store.get();
        const next = openAfter(
          { status, prevStatus, open, userToggled, autoOpen: options.autoOpen ?? "running" },
          options,
        );
        prevStatus = status;
        if (next !== open) setOpen(next, { reason: "auto" });
        const title = options.label ?? context.element("title")?.textContent?.trim();
        // The store takes `synced` after the listeners run, so state computed from the new options is read from it.
        const text = title && announcement(status, title, { ...context.store.get(), ...synced } as State);
        if (text) announce(text, { priority: "polite" });
      });

      return {
        isOpen: () => context.store.get().open,
        setOpen,
        expand: () => toggledBy(setOpen(true)),
        collapse: () => toggledBy(setOpen(false)),
        toggle: (event?: Event) => setOpen(!context.store.get().open, { reason: "trigger-press", event }),
        trigger: () => context.element("trigger"),
        bindStalled: stalled.bind,
        bindTitle: (title) => {
          if (title) {
            checkTitle();
            return checkTitle;
          }
          rooted = true;
          checkTitle();
          return () => {
            rooted = false;
          };
        },
        bindMotion: motion.bind,
        bindElapsed: (el) => {
          meta = el;
          updateElapsed(context.options());
          return () => {
            meta?.removeAttribute("data-elapsed");
            describe(undefined);
            meta = undefined;
            start = undefined;
            stopClock?.();
            stopClock = undefined;
          };
        },
      };
    },
    slots: (slot: SlotFactory<State, Api>) => ({
      root: slot({
        role: "group",
        attrs: (state, part) => ({
          ...(state.untitled
            ? { "aria-label": state.stepLabel ?? titleWords(state) }
            : { "aria-labelledby": `${part.id}-title` }),
          "data-step-part": "root",
          "data-status": state.status,
          "data-kind": state.kind,
          "data-stalled": state.stalled ? "" : undefined,
          [MOTION_SCOPE]: state.ownMotion,
          ...openAttrs(state.open),
          style: css({
            "--kind-step-duration":
              state.durationSeconds === undefined ? undefined : `${state.durationSeconds}s`,
          }),
        }),
        bind: (el, { api }) => {
          const release = holdTransitions(el);
          const unwatch = api.bindStalled();
          const unbindTitle = api.bindTitle(false);
          const unscope = api.bindMotion(el);
          const unpause = pauseOffscreen(el);
          return () => {
            release();
            unwatch();
            unbindTitle();
            unscope();
            unpause();
          };
        },
      }),
      trigger: slot({
        role: "button",
        focus: "native",
        press: ({ api }, event) => api.toggle(event),
        attrs: (state, part) => ({
          type: "button",
          "aria-expanded": String(state.open),
          "aria-controls": `${part.id}-content`,
          "aria-description": state.elapsed === undefined ? undefined : `${state.elapsed} elapsed`,
          "data-step-part": "trigger",
          "data-status": state.status,
          "data-motion": state.motion,
          ...openAttrs(state.open),
        }),
      }),
      icon: slot({
        attrs: (state) => ({
          "aria-hidden": "true",
          "data-step-part": "icon",
          "data-status-mark": "",
          "data-status": state.status,
          "data-motion": state.motion,
        }),
      }),
      title: slot({
        bind: (_el, { api }) => api.bindTitle(true),
        attrs: (state, part) => ({
          id: `${part.id}-title`,
          "data-step-part": "title",
          "data-status": state.status,
          "data-motion": state.motion,
        }),
      }),
      // While stalled, `step.css` shows "No update for 2 min" from `data-stalled` in place of the meta's own words.
      meta: slot({
        attrs: (state) => ({
          "data-step-part": "meta",
          "data-status": state.status,
          "data-timing": state.status === "running" && state.startedAt !== undefined ? "" : undefined,
          "data-stalled": state.stalled ? stalledText(state.stalledMinutes) : undefined,
        }),
        bind: (el, { api }) => api.bindElapsed(el),
      }),
      content: slot({
        attrs: (state, part) => ({
          id: `${part.id}-content`,
          "data-step-part": "content",
          "data-status": state.status,
          "data-motion": state.motion,
          ...openAttrs(state.open),
          ...hiddenAttrs(state.open || state.exiting, true),
        }),
        bind: (el, { api, store }) =>
          bindStepPanel(el, {
            isOpen: () => store.get().open,
            isExiting: () => store.get().exiting,
            motion: () => store.get().motion,
            reveal: (event) => api.setOpen(true, { reason: "find-in-page", event }),
            trigger: api.trigger,
            subscribe: store.subscribe,
            // TypeScript can't relate a StepState key to a `State` that only extends it.
            exited: () => store.set({ exiting: false } as Partial<State>),
          }),
      }),
      children: slot({ attrs: () => ({ "data-step-part": "children" }) }),
    }),
    agent: { actions: ["expand", "collapse"] },
  };
};
