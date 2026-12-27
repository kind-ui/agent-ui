import { announce, bindLayer, css, type SlotDefinition, type SlotFactory } from "@ui-sdk/core";
import type { BaseSlotProps } from "@ui-sdk/core/renderer";
import { type Label, type Translate, translate } from "./messages.js";

/** Full screen and zoom controls' words (`messages.fullScreen`), which every component that goes full screen shares. */
export type FullScreenMessages = {
  fullScreen: Label;
  zoomIn: Label;
  zoomOut: Label;
  /** The zoom level, which resets it. Gets `{percent}`, like "150%". */
  resetZoom: Label<{ percent: string }>;
  /** Announced as the zoom changes. Gets `{percent}`. */
  zoom: Label<{ percent: string }>;
};

export const FULL_SCREEN_MESSAGES: FullScreenMessages = {
  fullScreen: "Full screen",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  resetZoom: "{percent}, reset zoom",
  zoom: "Zoom {percent}",
};

const englishFullScreen = translate({ name: "fullScreen", defaults: FULL_SCREEN_MESSAGES });

/** The component's words, when its state holds a translator (`t`), else English. */
const wordsOf = (state: object): Translate<FullScreenMessages> =>
  (state as { t?: Translate<FullScreenMessages> }).t ?? englishFullScreen;

/**
 * Whether a component shows over the whole window, how far its content is zoomed (1 is its own size), and the height
 * its root keeps in the page meanwhile.
 */
export type FullScreenState = { expanded: boolean; zoom: number; held: number | undefined };

export const fullScreenState = (): FullScreenState => ({ expanded: false, zoom: 1, held: undefined });

/** The zoom levels + and − step through. A frame's page reflows at each one, so it stays between half and twice. */
export const FRAME_ZOOM = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
/** A drawing only scales, so it goes further. */
export const DIAGRAM_ZOOM = [0.5, 0.75, 1, 1.5, 2, 3, 4] as const;

type Store<State> = {
  get(): State;
  set(state: Partial<State>): void;
  subscribe(listener: () => void): () => void;
};

export type FullScreen = {
  /**
   * Shows the root over the whole window, where it is in the page, so a frame inside keeps running. Refused while no
   * surface is bound, since there would be nothing to show.
   */
  expand: () => boolean;
  /** Puts it back in the page, at its own size. */
  collapse: () => boolean;
  toggle: () => boolean;
  zoomIn: () => boolean;
  zoomOut: () => boolean;
  resetZoom: () => boolean;
  /** Whether a surface is bound, so it can go full screen. */
  bound: () => boolean;
  /** Whether a zoom step in (1) or out (-1) is left: it's full screen and not at that end of the levels. */
  canZoom: (direction: 1 | -1) => boolean;
  /** The surface's `keydown`: + and − step the zoom, 0 resets it, while it's full screen. */
  keydown: (event: KeyboardEvent) => void;
  /** The surface's `wheel`: Ctrl+wheel, and a trackpad pinch, zoom while it's full screen, once a frame. */
  wheel: (event: WheelEvent) => void;
  /** The surface's `focusout`: Tab past its last control puts it back, so focus never lands under it. */
  focusout: (event: FocusEvent, surface: Element | null) => void;
  /**
   * Binds the surface, the part inside the root that holds everything else: it goes full screen through the
   * Fullscreen API where the browser allows it, so Escape works with focus inside a frame, and joins the top layer as
   * a popover otherwise, where it is in the page either way, so a frame inside keeps its page. The root keeps the
   * surface's height meanwhile.
   */
  bind: (el: HTMLElement) => () => void;
};

export type FullScreenConfig = {
  /** Ends a wheel or pinch zoom on the nearest level, for a frame whose page reflows at each zoom. */
  snap?: boolean;
};

const percent = (zoom: number) => `${Math.round(zoom * 100)}%`;

const editable = (target: EventTarget | null) =>
  !!(target as Element | null)?.closest?.("input, textarea, select, [contenteditable]");

// How long after its last event a wheel or pinch counts as ended.
const GESTURE_END_MS = 150;

/** Full screen and zoom for a component's root, which a store holding `FullScreenState` keeps. */
export function createFullScreen<State extends FullScreenState>(
  store: Store<State>,
  levels: readonly number[],
  config: FullScreenConfig = {},
): FullScreen {
  const min = levels[0] ?? 1;
  const max = levels[levels.length - 1] ?? 1;
  let surfaces = 0;
  const setExpanded = (expanded: boolean) => {
    if (store.get().expanded === expanded || (expanded && surfaces === 0)) return false;
    store.set({ expanded, zoom: 1, ...(expanded ? {} : { held: undefined }) } as Partial<State>);
    return true;
  };
  const zoomTo = (zoom: number, said = true) => {
    const next = Math.min(max, Math.max(min, zoom));
    if (!store.get().expanded || Math.abs(next - store.get().zoom) < 0.001) return false;
    store.set({ zoom: next } as Partial<State>);
    if (said) announce(wordsOf(store.get())("zoom", { percent: percent(next) }), { priority: "polite" });
    return true;
  };
  const nextLevel = (direction: 1 | -1) => {
    const { zoom } = store.get();
    return direction === 1
      ? levels.find((level) => level > zoom + 0.001)
      : levels.findLast((level) => level < zoom - 0.001);
  };
  const step = (direction: 1 | -1) => {
    const next = nextLevel(direction);
    return next === undefined ? false : zoomTo(next);
  };
  const zoomIn = () => step(1);
  const zoomOut = () => step(-1);
  const resetZoom = () => zoomTo(1);

  // A pinch sends many small deltas: they add up between frames and the zoom changes once a frame.
  let delta = 0;
  let frame: ReturnType<typeof requestAnimationFrame> | undefined;
  let ending: ReturnType<typeof setTimeout> | undefined;
  const applyWheel = () => {
    frame = undefined;
    const factor = Math.exp(-delta / 200);
    delta = 0;
    zoomTo(store.get().zoom * factor, false);
  };
  const endGesture = () => {
    ending = undefined;
    if (frame !== undefined) {
      cancelAnimationFrame(frame);
      applyWheel();
    }
    const { zoom } = store.get();
    const nearest = config.snap
      ? levels.reduce((best, level) => (Math.abs(level - zoom) < Math.abs(best - zoom) ? level : best), 1)
      : zoom;
    if (!zoomTo(nearest)) {
      announce(wordsOf(store.get())("zoom", { percent: percent(store.get().zoom) }), { priority: "polite" });
    }
  };

  return {
    expand: () => setExpanded(true),
    collapse: () => setExpanded(false),
    toggle: () => setExpanded(!store.get().expanded),
    zoomIn,
    zoomOut,
    resetZoom,
    bound: () => surfaces > 0,
    canZoom: (direction) => store.get().expanded && nextLevel(direction) !== undefined,
    keydown: (event) => {
      if (!store.get().expanded || event.ctrlKey || event.metaKey || event.altKey || editable(event.target))
        return;
      const run = { "+": zoomIn, "=": zoomIn, "-": zoomOut, _: zoomOut, "0": resetZoom }[event.key];
      if (!run) return;
      event.preventDefault();
      run();
    },
    wheel: (event) => {
      if (!store.get().expanded || !event.ctrlKey) return;
      event.preventDefault();
      delta += event.deltaY;
      frame ??= requestAnimationFrame(applyWheel);
      clearTimeout(ending);
      ending = setTimeout(endGesture, GESTURE_END_MS);
    },
    focusout: (event, surface) => {
      const next = event.relatedTarget;
      if (store.get().expanded && surface && next instanceof Node && !surface.contains(next))
        setExpanded(false);
    },
    bind: (el) => {
      const doc = el.ownerDocument;
      surfaces += 1;
      let shown: "fullscreen" | "popover" | undefined;
      let layer: (() => void) | undefined;
      let returnTo: Element | null = null;
      const popover = () => {
        shown = "popover";
        layer = bindLayer(el, { topLayer: true, modal: true, onDismiss: () => setExpanded(false) });
      };
      const leave = () => {
        if (shown === "fullscreen" && doc.fullscreenElement === el) void doc.exitFullscreen().catch(() => {});
        layer?.();
        layer = undefined;
        shown = undefined;
        // bindLayer leaves `popover`, whose closed state is `display: none`, and the surface stays in the page.
        el.removeAttribute("popover");
        const target = returnTo as HTMLElement | null;
        returnTo = null;
        const active = doc.activeElement;
        if (target?.isConnected && (!active || active === doc.body || el.contains(active)))
          target.focus?.({ preventScroll: true });
      };
      // Escape, or the browser's own controls, leave the Fullscreen API's full screen without us.
      const change = () => {
        if (shown === "fullscreen" && doc.fullscreenElement !== el) setExpanded(false);
      };
      doc.addEventListener("fullscreenchange", change);
      const sync = () => {
        const { expanded } = store.get();
        if (expanded === (shown !== undefined)) return;
        if (!expanded) return leave();
        // Without a person's press the browser refuses the Fullscreen API, and iOS Safari lacks it for elements.
        const native = doc.fullscreenEnabled && typeof el.requestFullscreen === "function";
        // Set first, since writing `held` runs this again.
        shown = native ? "fullscreen" : "popover";
        // An expand that didn't start from inside, like an agent's or a view's, brings focus in and gives it back.
        // Safari doesn't focus a pressed button, so a press on the toggle leaves focus on the body: give it to the toggle.
        const active = doc.activeElement;
        const toggle = el.querySelector<HTMLElement>('[data-kind-full-screen="full-screen"]');
        returnTo = active && active !== doc.body ? active : toggle;
        // The surface is `display: contents` in the page, so its root has its size: read before it leaves the page,
        // and the root keeps this height meanwhile.
        store.set({ held: (el.parentElement ?? el).getBoundingClientRect().height } as Partial<State>);
        if (!active || !el.contains(active)) (toggle ?? el).focus({ preventScroll: true });
        if (!native) return popover();
        el.requestFullscreen({ navigationUI: "hide" }).then(
          // Collapsed while the browser was still entering it.
          () =>
            shown !== "fullscreen" &&
            doc.fullscreenElement === el &&
            void doc.exitFullscreen().catch(() => {}),
          () => shown === "fullscreen" && popover(),
        );
      };
      sync();
      const unsubscribe = store.subscribe(sync);
      return () => {
        unsubscribe();
        doc.removeEventListener("fullscreenchange", change);
        surfaces -= 1;
        if (shown) leave();
        if (surfaces > 0) return;
        clearTimeout(ending);
        if (frame !== undefined) cancelAnimationFrame(frame);
        frame = undefined;
        delta = 0;
        setExpanded(false);
      };
    },
  };
}

/** What the root writes: `data-expanded`, and the height it keeps while its surface is over the window. */
export const fullScreenRootAttrs = (state: FullScreenState) => ({
  "data-expanded": state.expanded ? "" : undefined,
  style: state.expanded && state.held !== undefined ? css({ height: `${state.held}px` }) : undefined,
});

/** What the surface writes: `data-expanded`, and the zoom as `--kind-zoom` for the part that scales. */
export const fullScreenSurfaceAttrs = (state: FullScreenState) => ({
  "data-expanded": state.expanded ? "" : undefined,
  style: state.expanded ? css({ "--kind-zoom": String(state.zoom) }) : undefined,
});

type FullScreenSlots<State extends FullScreenState, Api extends { fullScreen: FullScreen }> = Record<
  "surface" | "full-screen" | "zoom-out" | "zoom-reset" | "zoom-in",
  SlotDefinition<State, Api, BaseSlotProps, Record<never, never>>
>;

/**
 * The surface, the Full screen toggle and, while full screen, Zoom out, the zoom level (which resets it) and Zoom in. `part` names
 * each for the component's stylesheet, and `present` says when the toggle shows.
 */
export function fullScreenSlots<State extends FullScreenState, Api extends { fullScreen: FullScreen }>(
  slot: SlotFactory<State, Api>,
  part: (name: string) => Record<string, string>,
  levels: readonly number[],
  present: (state: State) => boolean = () => true,
): FullScreenSlots<State, Api> {
  const button = (name: string) => ({
    type: "button",
    "data-kind-icon-button": "",
    "data-kind-size": "sm",
    "data-kind-full-screen": name,
    ...part(name),
  });
  const zooms = (state: State) => state.expanded;
  const min = levels[0] ?? 1;
  const max = levels[levels.length - 1] ?? 1;
  return {
    surface: slot({
      attrs: (state) => ({ ...part("surface"), "data-kind-surface": "", ...fullScreenSurfaceAttrs(state) }),
      on: {
        keydown: (event, { api }) => api.fullScreen.keydown(event as KeyboardEvent),
        wheel: (event, { api }) => api.fullScreen.wheel(event as WheelEvent),
        // React hands the native event, whose `currentTarget` is React's root, so the surface is found from the target.
        focusout: (event, { api }) =>
          api.fullScreen.focusout(
            event as FocusEvent,
            event.target instanceof Element ? event.target.closest("[data-kind-surface]") : null,
          ),
      },
      bind: (el, { api }) => api.fullScreen.bind(el),
    }),
    "full-screen": slot({
      role: "button",
      focus: "native",
      present,
      press: ({ api }) => void api.fullScreen.toggle(),
      attrs: (state) => ({
        ...button("full-screen"),
        "aria-label": wordsOf(state)("fullScreen"),
        "aria-pressed": String(state.expanded),
        "aria-keyshortcuts": state.expanded ? "Escape" : undefined,
      }),
    }),
    "zoom-out": slot({
      role: "button",
      focus: "native",
      present: zooms,
      press: ({ api }) => void api.fullScreen.zoomOut(),
      attrs: (state) => ({
        ...button("zoom-out"),
        "aria-label": wordsOf(state)("zoomOut"),
        "aria-keyshortcuts": "-",
        "aria-disabled": state.zoom <= min + 0.001 ? "true" : undefined,
      }),
    }),
    "zoom-reset": slot({
      role: "button",
      focus: "native",
      present: zooms,
      press: ({ api }) => void api.fullScreen.resetZoom(),
      attrs: (state) => ({
        type: "button",
        "data-kind-button": "",
        "data-kind-size": "sm",
        "data-kind-full-screen": "zoom-reset",
        ...part("zoom-reset"),
        "aria-label": wordsOf(state)("resetZoom", { percent: percent(state.zoom) }),
        "aria-keyshortcuts": "0",
        "data-zoom": percent(state.zoom),
      }),
    }),
    "zoom-in": slot({
      role: "button",
      focus: "native",
      present: zooms,
      press: ({ api }) => void api.fullScreen.zoomIn(),
      attrs: (state) => ({
        ...button("zoom-in"),
        "aria-label": wordsOf(state)("zoomIn"),
        "aria-keyshortcuts": "+",
        "aria-disabled": state.zoom >= max - 0.001 ? "true" : undefined,
      }),
    }),
  };
}

/** The agent actions full screen offers, each only while it can run. */
export type FullScreenApi = {
  fullScreen: FullScreen;
  /** Shows the component over the whole window. Offered while it's in the page, with a surface, and has something to show. */
  readonly expand: (() => boolean) | undefined;
  /** Puts it back in the page. Offered while it's full screen. */
  readonly collapse: (() => boolean) | undefined;
  /** Zooms in a step. Offered while it's full screen and below the last level. */
  readonly zoomIn: (() => boolean) | undefined;
  /** Zooms out a step. Offered while it's full screen and above the first level. */
  readonly zoomOut: (() => boolean) | undefined;
  /** Shows it at its own size. Offered while it's full screen and zoomed. */
  readonly resetZoom: (() => boolean) | undefined;
};

export const FULL_SCREEN_ACTIONS = ["expand", "collapse", "zoomIn", "zoomOut", "resetZoom"] as const;

/**
 * Adds `fullScreen` and its actions to an api, as getters, so the agent bridge lists each only while it can run.
 * `available` says when it can go full screen, as the Full screen toggle's `present` does.
 */
export function withFullScreen<Api extends object, State extends FullScreenState>(
  api: Api,
  fullScreen: FullScreen,
  store: { get(): State },
  available: (state: State) => boolean = () => true,
): Api & FullScreenApi {
  const when = (test: (state: State) => boolean, run: () => boolean) => ({
    get: () => (test(store.get()) ? run : undefined),
    enumerable: true,
  });
  return Object.defineProperties(api, {
    fullScreen: { value: fullScreen, enumerable: true },
    expand: when((state) => !state.expanded && fullScreen.bound() && available(state), fullScreen.expand),
    collapse: when((state) => state.expanded, fullScreen.collapse),
    zoomIn: when(() => fullScreen.canZoom(1), fullScreen.zoomIn),
    zoomOut: when(() => fullScreen.canZoom(-1), fullScreen.zoomOut),
    resetZoom: when((state) => state.expanded && state.zoom !== 1, fullScreen.resetZoom),
  }) as Api & FullScreenApi;
}
